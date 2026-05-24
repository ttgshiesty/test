// Load header and footer includes
(function () {
    var headerPlaceholder = document.getElementById('header-placeholder');

    if (headerPlaceholder && headerPlaceholder.innerHTML.trim().length === 0) {
        fetch('/includes/header.html')
            .then(function (response) { return response.text(); })
            .then(function (html) {
                headerPlaceholder.outerHTML = html;
                initHeader();
            })
            .catch(function (error) { console.error('Error loading header:', error); });
    } else {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initHeader);
        } else {
            initHeader();
        }
    }

    function initHeader() {
        highlightActiveNav();
        ensureNavDOM();
        initPriorityNav();
        initMobileMenu();
        initAuthWidget();
    }

    // Inject the auth scripts once after the header is in the DOM. Scripts
    // assigned via outerHTML/innerHTML do not auto-execute, so we drop
    // proper <script> tags here.
    function loadAuthScript() {
        if (!document.getElementById('arc-auth-script')) {
            var s = document.createElement('script');
            s.id = 'arc-auth-script';
            s.src = '/js/auth.js';
            s.defer = true;
            document.head.appendChild(s);
        }
        if (!document.getElementById('arc-auth-modal-script')) {
            var m = document.createElement('script');
            m.id = 'arc-auth-modal-script';
            m.src = '/js/auth-modal.js';
            m.defer = true;
            document.head.appendChild(m);
        }
    }

    // Map pages get the marker UI (right-click menu + suggestion + private
    // marker modals). The script self-initializes; we only need to make sure
    // the bundle and its CSS are present in the document. Skip on non-map
    // pages so we don't ship the bytes everywhere.
    function loadMarkerUI() {
        if (!document.getElementById('map')) return;
        if (!document.getElementById('arc-marker-ui-css')) {
            var l = document.createElement('link');
            l.id = 'arc-marker-ui-css';
            l.rel = 'stylesheet';
            l.href = '/css/marker-ui.css';
            document.head.appendChild(l);
        }
        if (!document.getElementById('arc-marker-ui-script')) {
            var s = document.createElement('script');
            s.id = 'arc-marker-ui-script';
            s.src = '/js/marker-ui.js';
            s.defer = true;
            document.head.appendChild(s);
        }
        if (!document.getElementById('arc-admin-review-css')) {
            var rl = document.createElement('link');
            rl.id = 'arc-admin-review-css';
            rl.rel = 'stylesheet';
            rl.href = '/css/admin-review.css';
            document.head.appendChild(rl);
        }
        if (!document.getElementById('arc-admin-review-script')) {
            var rs = document.createElement('script');
            rs.id = 'arc-admin-review-script';
            rs.src = '/js/admin-review.js';
            rs.defer = true;
            document.head.appendChild(rs);
        }
    }
    // Defer marker UI loading so the map renderer gets uncontested main-thread
    // time during its first few frames. The right-click menu and admin panel
    // aren't needed until the user interacts, so a short delay is invisible.
    var _deferMarkerUI = (typeof requestIdleCallback === 'function')
        ? function () { requestIdleCallback(loadMarkerUI, { timeout: 4000 }); }
        : function () { setTimeout(loadMarkerUI, 2000); };
    _deferMarkerUI();

    // ⚠ GOTCHA: arcAuth is loaded asynchronously. We poll for a short window
    // in case the widget binds before the script finished downloading. After
    // that, we trust supabase-js's onAuthStateChange events to keep state
    // fresh (they wire up inside arcAuth.loadSupabase()).
    function whenAuthReady(cb) {
        if (window.arcAuth) return cb(window.arcAuth);
        var attempts = 0;
        var timer = setInterval(function () {
            if (window.arcAuth) {
                clearInterval(timer);
                cb(window.arcAuth);
            } else if (++attempts > 50) { // ~5s
                clearInterval(timer);
                console.warn('arcAuth never loaded; sign-in disabled on this page');
            }
        }, 100);
    }

    function initAuthWidget() {
        var widget = document.getElementById('authWidget');
        if (!widget) return;

        loadAuthScript();

        var signInBtn = document.getElementById('authSignInBtn');
        var profileBtn = document.getElementById('authProfileBtn');
        var menu = document.getElementById('authMenu');
        var menuName = document.getElementById('authMenuName');
        var menuTier = document.getElementById('authMenuTier');
        var nameEl = document.getElementById('authName');
        var avatarEl = document.getElementById('authAvatar');
        var signOutBtn = document.getElementById('authSignOutBtn');

        function setState(state) { widget.setAttribute('data-state', state); }
        function openMenu() {
            menu.hidden = false;
            profileBtn.setAttribute('aria-expanded', 'true');
        }
        function closeMenu() {
            menu.hidden = true;
            profileBtn.setAttribute('aria-expanded', 'false');
        }

        // ▶ HINT: any time the widget stays in "loading" state for > 8s on
        // an actual visit, something is wrong with auth.js loading or
        // supabase init. Switch to anon as a fallback so the user always
        // has a sign-in button, and surface the failure to the console.
        var fallbackTimer = setTimeout(function () {
            if (widget.getAttribute('data-state') === 'loading') {
                console.warn('[arcAuth] widget stuck in loading for 8s — falling back to anon. Run arcAuth.debug() in console to diagnose.');
                render(null);
            }
        }, 8000);

        // 💡 WHY both [hidden] and inline display:none: some browsers ignore
        // the [hidden] attribute when an element also has a display:flex
        // computed value. Setting display via .style is the bulletproof
        // way to make the button truly invisible regardless of CSS.
        function show(el) { el.hidden = false; el.style.display = ''; }
        function hide(el) { el.hidden = true; el.style.display = 'none'; }

        var statRow = document.getElementById('authMenuStat');
        var statVal = document.getElementById('authMenuStatVal');

        function render(user) {
            clearTimeout(fallbackTimer);
            if (!user) {
                setState('anon');
                show(signInBtn);
                hide(profileBtn);
                closeMenu();
                if (statRow) statRow.style.display = 'none';
                return;
            }
            setState('signed-in');
            hide(signInBtn);
            show(profileBtn);
            var name = user.display_name || user.email || 'Profile';
            nameEl.textContent = name;
            menuName.textContent = name;
            var tier = (user.tier || 'free').toString();
            menuTier.textContent = tier === 'free' ? 'Free' : tier.charAt(0).toUpperCase() + tier.slice(1);
            if (user.avatar_url) {
                avatarEl.style.backgroundImage = 'url("' + user.avatar_url + '")';
                avatarEl.textContent = '';
            } else {
                avatarEl.style.backgroundImage = '';
                avatarEl.textContent = (name[0] || '?').toUpperCase();
                avatarEl.style.display = 'flex';
                avatarEl.style.alignItems = 'center';
                avatarEl.style.justifyContent = 'center';
                avatarEl.style.fontSize = '0.75em';
                avatarEl.style.color = '#5a9ae0';
                avatarEl.style.background = '#2a2a2a';
            }
        }

        var MAP_DIRECTORY = [
            { id: 'riven-tides', name: 'Riven Tides', url: '/maps/riven-tides' },
            { id: 'buried-city', name: 'Buried City', url: '/maps/buried-city' },
            { id: 'dam-battlegrounds', name: 'Dam Battlegrounds', url: '/maps/dam-battlegrounds' },
            { id: 'spaceport', name: 'Spaceport', url: '/maps/spaceport' },
            { id: 'blue-gate', name: 'Blue Gate', url: '/maps/blue-gate' },
            { id: 'stella-montis', name: 'Stella Montis', url: '/maps/stella-montis' },
        ];

        var adminBox = document.getElementById('authMenuAdmin');

        function fetchMenuStats() {
            if (!window.arcAuth) return;
            window.arcAuth.getAccessToken().then(function (tok) {
                if (!tok) return;
                if (statRow) {
                    fetch('/api/markers/my-stats', { headers: { Authorization: 'Bearer ' + tok } })
                        .then(function (r) { return r.ok ? r.json() : null; })
                        .then(function (s) {
                            if (!s) return;
                            statVal.textContent = s.approved || 0;
                            statRow.style.display = '';
                        });
                }
                if (adminBox && window.arcAuth.isAdmin()) {
                    fetch('/api/admin/markers/pending-counts', { headers: { Authorization: 'Bearer ' + tok } })
                        .then(function (r) { return r.ok ? r.json() : null; })
                        .then(function (data) {
                            if (!data) return;
                            var counts = data.counts || {};
                            var html = '<div class="auth-menu-admin__title">Pending review</div>';
                            MAP_DIRECTORY.forEach(function (m) {
                                var n = counts[m.id] || 0;
                                var cls = n === 0 ? 'auth-menu-admin__count auth-menu-admin__count--zero' : 'auth-menu-admin__count';
                                html += '<a href="' + m.url + '?review=1" class="auth-menu-admin__row">'
                                    + '<span>' + m.name + '</span>'
                                    + '<span class="' + cls + '">' + n + '</span>'
                                    + '</a>';
                            });
                            adminBox.innerHTML = html;
                            adminBox.style.display = '';
                        });
                }
            });
        }

        // Sign-in button now opens the modal (Discord OAuth + email/pw).
        // The modal calls arcAuth.signInDiscord() / signInEmail / signUpEmail
        // directly — no return-to bookkeeping needed because the OAuth
        // callback lands back on the same page.
        signInBtn.addEventListener('click', function () {
            if (window.arcAuthModal) {
                window.arcAuthModal.open('login');
            } else {
                // Modal script not yet loaded (race) — wait briefly, then open.
                var attempts = 0;
                var iv = setInterval(function () {
                    if (window.arcAuthModal) {
                        clearInterval(iv);
                        window.arcAuthModal.open('login');
                    } else if (++attempts > 50) {
                        clearInterval(iv);
                        console.warn('[arcAuth] modal never loaded; falling back to direct Discord OAuth');
                        if (window.arcAuth) window.arcAuth.signInDiscord();
                    }
                }, 100);
            }
        });
        profileBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            if (menu.hidden) { openMenu(); fetchMenuStats(); } else closeMenu();
        });
        signOutBtn.addEventListener('click', function () {
            whenAuthReady(function (auth) { auth.signOut(); });
            closeMenu();
        });
        document.addEventListener('click', function (e) {
            if (menu.hidden) return;
            if (!widget.contains(e.target)) closeMenu();
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') closeMenu();
        });

        // Allow any link/button on the site to open the modal via
        // [data-auth-open="login"] / "register" attributes — handy for
        // CTAs in the body of the page.
        document.addEventListener('click', function (e) {
            var trigger = e.target.closest && e.target.closest('[data-auth-open]');
            if (!trigger) return;
            e.preventDefault();
            var view = trigger.getAttribute('data-auth-open') || 'login';
            if (window.arcAuthModal) window.arcAuthModal.open(view);
        });

        whenAuthReady(function (auth) {
            auth.onState(render);
        });
    }

    function loadFooter() {
        var footerPlaceholder = document.getElementById('footer-placeholder');
        if (!footerPlaceholder) return;

        fetch('/includes/footer.html')
            .then(function (response) {
                if (!response.ok) throw new Error('HTTP error! status: ' + response.status);
                return response.text();
            })
            .then(function (html) {
                footerPlaceholder.innerHTML = html;
            })
            .catch(function (error) { console.error('Error loading footer:', error); });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', loadFooter);
    } else {
        loadFooter();
    }

    function highlightActiveNav() {
        var path = window.location.pathname;
        document.querySelectorAll('nav a[data-nav]').forEach(function (link) {
            var navId = link.getAttribute('data-nav');
            if (
                (navId === 'home' && (path === '/' || path === '/index.html')) ||
                (navId !== 'home' && path.includes('/' + navId + '/'))
            ) {
                link.classList.add('active');
            }
        });
    }

    // Ensure hamburger is after nav and overflow menu exists (handles hardcoded headers)
    function ensureNavDOM() {
        var nav = document.getElementById('mainNav');
        var menuToggle = document.getElementById('mobileMenuToggle');
        if (!nav || !menuToggle) return;

        var parent = nav.parentNode;

        // Move hamburger after nav if it's currently before it
        var children = Array.prototype.slice.call(parent.children);
        if (children.indexOf(menuToggle) < children.indexOf(nav)) {
            parent.insertBefore(menuToggle, nav.nextSibling);
        }

        // Create overflow menu if it doesn't exist
        if (!document.getElementById('navOverflowMenu')) {
            var overflow = document.createElement('div');
            overflow.className = 'nav-overflow-menu';
            overflow.id = 'navOverflowMenu';
            overflow.innerHTML = '<ul></ul>';
            parent.insertBefore(overflow, menuToggle.nextSibling);
        }
    }

    function initMobileMenu() {
        var menuToggle = document.getElementById('mobileMenuToggle');
        var mainNav = document.getElementById('mainNav');
        if (!menuToggle || !mainNav) return;

        // Clone to strip old listeners
        var newToggle = menuToggle.cloneNode(true);
        menuToggle.parentNode.replaceChild(newToggle, menuToggle);

        newToggle.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var overflowMenu = document.getElementById('navOverflowMenu');

            if (window.innerWidth <= 768) {
                newToggle.classList.toggle('active');
                mainNav.classList.toggle('active');
                if (overflowMenu) overflowMenu.classList.remove('active');
            } else if (overflowMenu && newToggle.classList.contains('has-overflow')) {
                newToggle.classList.toggle('active');
                overflowMenu.classList.toggle('active');
                mainNav.classList.remove('active');
            }
        });

        document.querySelectorAll('nav a').forEach(function (link) {
            link.addEventListener('click', function () {
                var overflowMenu = document.getElementById('navOverflowMenu');
                newToggle.classList.remove('active');
                mainNav.classList.remove('active');
                if (overflowMenu) overflowMenu.classList.remove('active');
            });
        });

        document.addEventListener('click', function (event) {
            var overflowMenu = document.getElementById('navOverflowMenu');
            var isInsideNav = mainNav.contains(event.target);
            var isOnToggle = newToggle.contains(event.target);
            var isInsideOverflow = overflowMenu && overflowMenu.contains(event.target);

            if (!isInsideNav && !isOnToggle && !isInsideOverflow) {
                newToggle.classList.remove('active');
                mainNav.classList.remove('active');
                if (overflowMenu) overflowMenu.classList.remove('active');
            }
        });
    }

    function initPriorityNav() {
        var nav = document.getElementById('mainNav');
        if (!nav) return;
        var navUl = nav.querySelector('ul');
        if (!navUl) return;

        var overflowMenu = document.getElementById('navOverflowMenu');
        if (!overflowMenu) return;
        var overflowUl = overflowMenu.querySelector('ul');

        var navItems = Array.prototype.slice.call(navUl.querySelectorAll('li')).filter(function (li) {
            return !li.classList.contains('language-switcher');
        });

        function updateNav() {
            navItems.forEach(function (item) { item.classList.remove('nav-item-hidden'); });
            overflowUl.innerHTML = '';

            var menuToggle = document.getElementById('mobileMenuToggle');

            if (window.innerWidth <= 768) {
                if (menuToggle) menuToggle.classList.remove('has-overflow');
                overflowMenu.classList.remove('active');
                return;
            }

            var headerContainer = nav.closest('.header-container');
            if (!headerContainer) return;

            var containerRect = headerContainer.getBoundingClientRect();
            var coffeeBtn = headerContainer.querySelector('.coffee-button-container') ||
                            headerContainer.querySelector('.coffee-button');
            var authWidget = headerContainer.querySelector('.auth-widget');
            var gap = 25;
            var padding = 20;

            var reservedRight = padding;
            if (coffeeBtn) reservedRight += coffeeBtn.offsetWidth + gap;
            // Auth widget sits to the right of the coffee button. Reserve its
            // current width too so priority-nav doesn't overlap it.
            if (authWidget) reservedRight += authWidget.offsetWidth + 12;

            var maxRight = containerRect.right - reservedRight;
            var hasOverflow = false;

            for (var i = navItems.length - 1; i >= 0; i--) {
                if (navItems[i].getBoundingClientRect().right > maxRight) {
                    hasOverflow = true;
                    break;
                }
            }

            if (hasOverflow) {
                var toggleWidth = 30 + gap;
                maxRight -= toggleWidth;

                for (var j = navItems.length - 1; j >= 0; j--) {
                    if (navItems[j].getBoundingClientRect().right > maxRight) {
                        navItems[j].classList.add('nav-item-hidden');
                    } else {
                        break;
                    }
                }

                navItems.forEach(function (item) {
                    if (item.classList.contains('nav-item-hidden')) {
                        var clone = item.cloneNode(true);
                        clone.classList.remove('nav-item-hidden');
                        overflowUl.appendChild(clone);
                    }
                });

                overflowUl.querySelectorAll('a').forEach(function (link) {
                    link.addEventListener('click', function () {
                        var toggle = document.getElementById('mobileMenuToggle');
                        if (toggle) toggle.classList.remove('active');
                        overflowMenu.classList.remove('active');
                    });
                });

                if (menuToggle) menuToggle.classList.add('has-overflow');
            } else {
                if (menuToggle) menuToggle.classList.remove('has-overflow');
                overflowMenu.classList.remove('active');
                if (menuToggle) menuToggle.classList.remove('active');
            }
        }

        updateNav();

        var resizeTimer;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(updateNav, 150);
        });
    }
})();
