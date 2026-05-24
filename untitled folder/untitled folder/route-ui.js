// Arc Raiders Hub - Route Planning UI Controller
// Handles all user interactions for route planning
(function () {
    'use strict';

    class RouteUI {
        constructor(routeManager, routeRenderer, onWaypointPlace) {
            this.routeManager = routeManager;
            this.routeRenderer = routeRenderer;
            this.onWaypointPlace = onWaypointPlace; // Callback for when user clicks to place waypoint
            
            this.isAccordionExpanded = false;
            
            this.initializeUI();
            this.attachEventListeners();
            this.refreshRouteList();
        }

        // ============================================
        // Initialization
        // ============================================

        initializeUI() {
            // Accordion toggle (support both click and touch)
            const header = document.querySelector('.route-accordion-header');
            if (header) {
                header.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this.toggleAccordion();
                });
                header.addEventListener('touchend', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this.toggleAccordion();
                });
            }

            // Line thickness slider
            const thicknessSlider = document.getElementById('line-thickness-slider');
            const thicknessValue = document.getElementById('line-thickness-value');
            if (thicknessSlider && thicknessValue) {
                // Set initial value from saved setting
                const savedThickness = this.routeManager.getLineThickness();
                thicknessSlider.value = savedThickness;
                thicknessValue.textContent = savedThickness;

                thicknessSlider.addEventListener('input', (e) => {
                    const value = parseInt(e.target.value);
                    thicknessValue.textContent = value;
                    this.routeRenderer.setLineThickness(value);
                });

                // Make sidebar transparent while dragging (same as marker scale slider)
                const sidebar = document.querySelector('.sidebar');
                if (sidebar) {
                    const makeSidebarTransparent = () => {
                        sidebar.style.transition = 'background 0.15s ease, backdrop-filter 0.15s ease';
                        sidebar.style.background = 'rgba(15, 15, 15, 0.2)';
                        sidebar.style.backdropFilter = 'blur(2px)';
                        sidebar.style.webkitBackdropFilter = 'blur(2px)';
                    };

                    const restoreSidebarOpacity = () => {
                        sidebar.style.transition = 'background 0.3s ease, backdrop-filter 0.3s ease';
                        sidebar.style.background = '';
                        sidebar.style.backdropFilter = '';
                        sidebar.style.webkitBackdropFilter = '';
                    };

                    // Mouse events
                    thicknessSlider.addEventListener('mousedown', makeSidebarTransparent);
                    thicknessSlider.addEventListener('mouseup', restoreSidebarOpacity);

                    // Touch events (mobile)
                    thicknessSlider.addEventListener('touchstart', makeSidebarTransparent);
                    thicknessSlider.addEventListener('touchend', restoreSidebarOpacity);
                    thicknessSlider.addEventListener('touchcancel', restoreSidebarOpacity);
                }
            }

            // Create route button
            const createBtn = document.getElementById('create-route-btn');
            if (createBtn) {
                createBtn.addEventListener('click', () => this.showCreateRouteModal());
            }

            // Route creation controls
            const undoBtn = document.getElementById('undo-waypoint-btn');
            const finishBtn = document.getElementById('finish-route-btn');
            const cancelBtn = document.getElementById('cancel-route-btn');

            if (undoBtn) undoBtn.addEventListener('click', () => this.undoWaypoint());
            if (finishBtn) finishBtn.addEventListener('click', () => this.finishRoute());
            if (cancelBtn) cancelBtn.addEventListener('click', () => this.cancelRoute());

            // Navigation controls
            const prevBtn = document.getElementById('prev-waypoint-btn');
            const nextBtn = document.getElementById('next-waypoint-btn');
            const stopNavBtn = document.getElementById('stop-navigation-btn');

            if (prevBtn) prevBtn.addEventListener('click', () => this.previousWaypoint());
            if (nextBtn) nextBtn.addEventListener('click', () => this.nextWaypoint());
            if (stopNavBtn) stopNavBtn.addEventListener('click', () => this.stopNavigation());

            // Mobile floating controls
            const mobileFinish = document.getElementById('mobile-finish-route-btn');
            const mobileUndo = document.getElementById('mobile-undo-waypoint-btn');
            const mobileCancel = document.getElementById('mobile-cancel-route-btn');

            if (mobileFinish) mobileFinish.addEventListener('click', () => this.finishRoute());
            if (mobileUndo) mobileUndo.addEventListener('click', () => this.undoWaypoint());
            if (mobileCancel) mobileCancel.addEventListener('click', () => this.cancelRoute());
        }

        attachEventListeners() {
            // Listen for ESC key to exit route creation
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    if (this.routeManager.isCreatingRoute) {
                        this.cancelRoute();
                    }
                }
            });
        }

        // ============================================
        // Accordion Control
        // ============================================

        toggleAccordion() {
            this.isAccordionExpanded = !this.isAccordionExpanded;
            const content = document.getElementById('route-accordion-content');
            const arrow = document.getElementById('route-accordion-arrow');
            
            if (content) {
                content.style.display = this.isAccordionExpanded ? 'block' : 'none';
            }
            
            if (arrow) {
                arrow.style.transform = this.isAccordionExpanded ? 'rotate(180deg)' : 'rotate(0deg)';
            }
        }

        expandAccordion() {
            if (!this.isAccordionExpanded) {
                this.toggleAccordion();
            }
        }

        // ============================================
        // Route List Management
        // ============================================

        refreshRouteList() {
            const container = document.getElementById('route-list-container');
            if (!container) return;

            const routes = this.routeManager.routes;

            if (routes.length === 0) {
                container.innerHTML = '<div style="font-size: 0.75em; color: #666; padding: 10px; text-align: center;">No routes created yet</div>';
                return;
            }

            container.innerHTML = routes.map(route => this.createRouteListItem(route)).join('');

            // Attach event listeners to route items
            routes.forEach(route => {
                this.attachRouteItemListeners(route.id);
            });

            // Update create button state
            this.updateCreateButtonState();
        }

        createRouteListItem(route) {
            const gradientStyle = `background: linear-gradient(90deg, ${route.startColor} 0%, ${route.endColor} 100%);`;
            const waypointCount = route.waypoints.length;
            const visibleClass = route.visible ? 'visible' : 'hidden';
            const tooltip = route.comment ? this.escapeHtml(route.comment) : '';
            
            return `
                <div class="route-item-wrapper" data-route-id="${route.id}">
                    <button class="route-visibility-toggle" data-action="toggle-visibility" title="${route.visible ? 'Hide route' : 'Show route'}">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            ${route.visible ? 
                                '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>' :
                                '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>'
                            }
                        </svg>
                    </button>
                    <div class="route-item ${visibleClass}" data-action="toggle-visibility" title="${tooltip}">
                        <div class="route-item-name">
                            ${this.escapeHtml(route.name)} (${waypointCount})
                        </div>
                        <div class="route-gradient-preview" style="${gradientStyle}"></div>
                        <div class="route-item-actions">
                            <button class="route-action-btn navigate" data-action="navigate" title="Navigate">
                                ▶
                            </button>
                            <button class="route-action-btn edit" data-action="edit" title="Edit">
                                ✏️
                            </button>
                            <button class="route-action-btn delete" data-action="delete" title="Delete">
                                🗑️
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }

        attachRouteItemListeners(routeId) {
            const wrapper = document.querySelector(`.route-item-wrapper[data-route-id="${routeId}"]`);
            if (!wrapper) return;

            // Toggle visibility - both eye icon and entire route item
            const visToggle = wrapper.querySelector('.route-visibility-toggle');
            const routeItem = wrapper.querySelector('.route-item');
            
            if (visToggle) {
                visToggle.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.toggleRouteVisibility(routeId);
                });
            }
            
            if (routeItem) {
                routeItem.addEventListener('click', (e) => {
                    // Only toggle if not clicking action buttons
                    if (!e.target.closest('.route-action-btn')) {
                        this.toggleRouteVisibility(routeId);
                    }
                });
            }

            // Navigate
            const navBtn = wrapper.querySelector('[data-action="navigate"]');
            if (navBtn) {
                navBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.startNavigation(routeId);
                });
            }

            // Edit
            const editBtn = wrapper.querySelector('[data-action="edit"]');
            if (editBtn) {
                editBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.editRoute(routeId);
                });
            }

            // Delete
            const deleteBtn = wrapper.querySelector('[data-action="delete"]');
            if (deleteBtn) {
                deleteBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.deleteRoute(routeId);
                });
            }
        }

        updateCreateButtonState() {
            const btn = document.getElementById('create-route-btn');
            if (!btn) return;

            const canCreate = this.routeManager.canCreateRoute();
            btn.disabled = !canCreate;
            
            if (!canCreate) {
                btn.style.opacity = '0.5';
                btn.style.cursor = 'not-allowed';
                btn.title = `Maximum ${this.routeManager.maxRoutes} routes allowed (delete one to create new)`;
            } else {
                btn.style.opacity = '1';
                btn.style.cursor = 'pointer';
                btn.title = 'Create new route';
            }
        }

        // ============================================
        // Create Route Modal
        // ============================================

        showCreateRouteModal() {
            if (!this.routeManager.canCreateRoute()) {
                alert(`Maximum ${this.routeManager.maxRoutes} routes allowed. Delete a route to create a new one.`);
                return;
            }

            const modal = this.createModal('Create New Route', `
                <div class="route-form-group">
                    <label class="route-form-label">Route Name</label>
                    <input type="text" id="route-name-input" class="route-form-input" value="Route ${this.routeManager.routes.length + 1}" maxlength="50">
                </div>
                <div class="route-form-group">
                    <label class="route-form-label">Comment (Optional)</label>
                    <textarea id="route-comment-input" class="route-form-input" placeholder="Add notes about this route..." maxlength="200" rows="3"></textarea>
                </div>
                <div class="route-form-group">
                    <label class="route-form-label">Route Colors (Gradient)</label>
                    <div class="route-color-picker-group">
                        <div class="route-color-picker-item">
                            <label class="route-form-label" style="font-size: 0.65em;">Start Color</label>
                            <input type="color" id="route-start-color" class="route-color-picker" value="#ff9500">
                        </div>
                        <div class="route-color-picker-item">
                            <label class="route-form-label" style="font-size: 0.65em;">End Color</label>
                            <input type="color" id="route-end-color" class="route-color-picker" value="#00d2ff">
                        </div>
                    </div>
                </div>
                <div style="font-size: 0.75em; color: #666; margin-top: 10px; line-height: 1.5;">
                    💡 After creating, click anywhere on the map to place waypoints for your route.
                </div>
            `, [
                { text: 'Cancel', type: 'secondary', action: () => this.closeModal() },
                { text: 'Start Creating', type: 'primary', action: () => this.handleCreateRoute() }
            ]);

            document.body.appendChild(modal);

            // Focus on name input
            setTimeout(() => {
                const input = document.getElementById('route-name-input');
                if (input) {
                    input.focus();
                    input.select();
                }
            }, 100);
        }

        handleCreateRoute() {
            const nameInput = document.getElementById('route-name-input');
            const commentInput = document.getElementById('route-comment-input');
            const startColorInput = document.getElementById('route-start-color');
            const endColorInput = document.getElementById('route-end-color');

            const name = nameInput ? nameInput.value.trim() : '';
            const comment = commentInput ? commentInput.value.trim() : '';
            const startColor = startColorInput ? startColorInput.value : '#ff9500';
            const endColor = endColorInput ? endColorInput.value : '#00d2ff';

            if (!name) {
                alert('Please enter a route name');
                return;
            }

            this.closeModal();

            // Start route creation mode
            const success = this.routeManager.startCreating({
                name: name,
                comment: comment,
                startColor: startColor,
                endColor: endColor
            });

            if (success) {
                this.showCreationControls();
                this.expandAccordion();
                
                // Close sidebar on mobile
                this.closeSidebarOnMobile();
                
                // Show mobile controls
                this.showMobileControls();
                
                // Show instruction
                this.showToast('Click on the map to place waypoints. ESC to cancel.');
                
                // Notify parent that we're in waypoint placement mode
                if (this.onWaypointPlace) {
                    this.onWaypointPlace(true);
                }
            }
        }

        // ============================================
        // Route Creation Controls
        // ============================================

        showCreationControls() {
            const controls = document.getElementById('route-creation-controls');
            const createBtn = document.getElementById('create-route-btn');
            
            if (controls) controls.style.display = 'block';
            if (createBtn) createBtn.style.display = 'none';
        }

        hideCreationControls() {
            const controls = document.getElementById('route-creation-controls');
            const createBtn = document.getElementById('create-route-btn');
            
            if (controls) controls.style.display = 'none';
            if (createBtn) createBtn.style.display = 'flex';
        }

        undoWaypoint() {
            const removed = this.routeManager.undoLastWaypoint();
            if (removed) {
                this.routeRenderer.renderRoute(this.routeManager.activeRoute.id);
                this.showToast('Waypoint removed');
            }
        }

        finishRoute() {
            const completed = this.routeManager.finishCreating();
            
            if (completed) {
                this.hideCreationControls();
                this.hideMobileControls(); // Hide mobile controls
                this.refreshRouteList();
                this.routeRenderer.renderRoute(completed.id);
                this.showToast(`Route "${completed.name}" created with ${completed.waypoints.length} waypoints`);
                
                // Send Google Analytics event
                if (typeof gtag !== 'undefined') {
                    gtag('event', 'user_route_created', {
                        'waypoint_count': completed.waypoints.length,
                        'map_name': this.routeManager.mapName,
                        'has_comment': completed.comment ? true : false
                    });
                }
                
                // Notify parent
                if (this.onWaypointPlace) {
                    this.onWaypointPlace(false);
                }
            }
        }

        cancelRoute() {
            if (!confirm('Cancel route creation? All waypoints will be lost.')) {
                return;
            }

            const routeId = this.routeManager.activeRoute ? this.routeManager.activeRoute.id : null;
            this.routeManager.cancelCreating();
            
            if (routeId) {
                this.routeRenderer.clearRoute(routeId);
            }
            
            this.hideCreationControls();
            this.hideMobileControls(); // Hide mobile controls
            this.refreshRouteList();
            this.showToast('Route creation cancelled');
            
            // Notify parent
            if (this.onWaypointPlace) {
                this.onWaypointPlace(false);
            }
        }

        handleMapClick(x, y) {
            if (!this.routeManager.isCreatingRoute) return false;

            const waypoint = this.routeManager.addWaypointToActiveRoute(x, y);
            if (waypoint) {
                this.routeRenderer.renderRoute(this.routeManager.activeRoute.id);
                return true; // Consumed the click
            }
            
            return false;
        }

        // ============================================
        // Route Actions
        // ============================================

        toggleRouteVisibility(routeId) {
            const visible = this.routeManager.toggleRouteVisibility(routeId);
            this.routeRenderer.updateRouteVisibility(routeId);
            this.refreshRouteList();
        }

        startNavigation(routeId) {
            const success = this.routeManager.startNavigation(routeId);
            if (success) {
                this.showNavigationControls();
                this.routeRenderer.renderNavigationMode(routeId);
                this.updateNavigationProgress();
            }
        }

        stopNavigation() {
            const routeId = this.routeManager.currentRouteId;
            this.routeManager.stopNavigation();
            this.hideNavigationControls();
            
            // Re-render full route
            if (routeId) {
                this.routeRenderer.renderRoute(routeId);
            }
        }

        nextWaypoint() {
            const waypoint = this.routeManager.nextWaypoint();
            if (waypoint) {
                this.routeRenderer.updateNavigationDisplay();
                this.updateNavigationProgress();
            } else {
                this.showToast('Route complete!');
            }
        }

        previousWaypoint() {
            const waypoint = this.routeManager.previousWaypoint();
            if (waypoint) {
                this.routeRenderer.updateNavigationDisplay();
                this.updateNavigationProgress();
            }
        }

        showNavigationControls() {
            const controls = document.getElementById('route-navigation-controls');
            if (controls) controls.style.display = 'block';
            
            this.expandAccordion();
        }

        hideNavigationControls() {
            const controls = document.getElementById('route-navigation-controls');
            if (controls) controls.style.display = 'none';
        }

        updateNavigationProgress() {
            const current = this.routeManager.getCurrentWaypoint();
            if (!current) return;

            const progressEl = document.getElementById('nav-progress');
            if (progressEl) {
                progressEl.textContent = `Waypoint ${current.index + 1} of ${current.total}`;
            }

            // Update button states
            const prevBtn = document.getElementById('prev-waypoint-btn');
            const nextBtn = document.getElementById('next-waypoint-btn');

            if (prevBtn) {
                prevBtn.disabled = current.index === 0;
                prevBtn.style.opacity = current.index === 0 ? '0.5' : '1';
            }

            if (nextBtn) {
                nextBtn.disabled = current.index === current.total - 1;
                nextBtn.style.opacity = current.index === current.total - 1 ? '0.5' : '1';
            }
        }

        editRoute(routeId) {
            const route = this.routeManager.getRoute(routeId);
            if (!route) return;

            const modal = this.createModal('Edit Route', `
                <div class="route-form-group">
                    <label class="route-form-label">Route Name</label>
                    <input type="text" id="edit-route-name" class="route-form-input" value="${this.escapeHtml(route.name)}" maxlength="50">
                </div>
                <div class="route-form-group">
                    <label class="route-form-label">Comment (Optional)</label>
                    <textarea id="edit-route-comment" class="route-form-input" placeholder="Add notes about this route..." maxlength="200" rows="3">${this.escapeHtml(route.comment || '')}</textarea>
                </div>
                <div class="route-form-group">
                    <label class="route-form-label">Route Colors (Gradient)</label>
                    <div class="route-color-picker-group">
                        <div class="route-color-picker-item">
                            <label class="route-form-label" style="font-size: 0.65em;">Start Color</label>
                            <input type="color" id="edit-start-color" class="route-color-picker" value="${route.startColor}">
                        </div>
                        <div class="route-color-picker-item">
                            <label class="route-form-label" style="font-size: 0.65em;">End Color</label>
                            <input type="color" id="edit-end-color" class="route-color-picker" value="${route.endColor}">
                        </div>
                    </div>
                </div>
                <div style="font-size: 0.75em; color: #666; margin-top: 10px;">
                    Waypoints: ${route.waypoints.length}
                </div>
            `, [
                { text: 'Cancel', type: 'secondary', action: () => this.closeModal() },
                { text: 'Save Changes', type: 'primary', action: () => this.handleEditRoute(routeId) }
            ]);

            document.body.appendChild(modal);
        }

        handleEditRoute(routeId) {
            const nameInput = document.getElementById('edit-route-name');
            const commentInput = document.getElementById('edit-route-comment');
            const startColorInput = document.getElementById('edit-start-color');
            const endColorInput = document.getElementById('edit-end-color');

            const name = nameInput ? nameInput.value.trim() : '';
            const comment = commentInput ? commentInput.value.trim() : '';
            const startColor = startColorInput ? startColorInput.value : null;
            const endColor = endColorInput ? endColorInput.value : null;

            if (!name) {
                alert('Please enter a route name');
                return;
            }

            this.routeManager.updateRoute(routeId, {
                name: name,
                comment: comment,
                startColor: startColor,
                endColor: endColor
            });

            this.closeModal();
            this.refreshRouteList();
            this.routeRenderer.renderRoute(routeId);
            this.showToast('Route updated');
        }

        deleteRoute(routeId) {
            const route = this.routeManager.getRoute(routeId);
            if (!route) return;

            if (!confirm(`Delete route "${route.name}"? This cannot be undone.`)) {
                return;
            }

            // Check if this is the currently navigating route
            const isNavigating = this.routeManager.isNavigating && this.routeManager.currentRouteId === routeId;

            this.routeManager.deleteRoute(routeId);
            this.routeRenderer.clearRoute(routeId);
            this.refreshRouteList();
            
            // If we were navigating this route, hide navigation controls
            if (isNavigating) {
                this.hideNavigationControls();
            }
            
            this.showToast('Route deleted');
        }

        // ============================================
        // Modal System
        // ============================================

        createModal(title, bodyHTML, buttons) {
            const overlay = document.createElement('div');
            overlay.className = 'route-modal-overlay';
            overlay.id = 'route-modal-overlay';

            const buttonsHTML = buttons.map(btn => 
                `<button class="route-modal-btn route-modal-btn-${btn.type}" data-action="${btn.text}">${btn.text}</button>`
            ).join('');

            overlay.innerHTML = `
                <div class="route-modal">
                    <div class="route-modal-header">
                        <h2>${title}</h2>
                    </div>
                    <div class="route-modal-body">
                        ${bodyHTML}
                    </div>
                    <div class="route-modal-footer">
                        ${buttonsHTML}
                    </div>
                </div>
            `;

            // Attach button listeners
            buttons.forEach(btn => {
                const element = overlay.querySelector(`[data-action="${btn.text}"]`);
                if (element) {
                    element.addEventListener('click', btn.action);
                }
            });

            // Close on overlay click
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    this.closeModal();
                }
            });

            return overlay;
        }

        closeModal() {
            const modal = document.getElementById('route-modal-overlay');
            if (modal) {
                modal.remove();
            }
        }

        // ============================================
        // Toast Notifications
        // ============================================

        showToast(message, duration = 3000) {
            // Remove existing toast
            const existing = document.getElementById('route-toast');
            if (existing) existing.remove();

            const toast = document.createElement('div');
            toast.id = 'route-toast';
            toast.style.cssText = `
                position: fixed;
                bottom: 30px;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(0, 0, 0, 0.9);
                color: var(--accent-primary);
                padding: 12px 24px;
                border: 1px solid var(--accent-primary);
                border-radius: 4px;
                font-family: var(--font-tech);
                font-size: 0.85em;
                z-index: 11000;
                animation: slideUpFade 0.3s;
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
            `;
            toast.textContent = message;

            document.body.appendChild(toast);

            setTimeout(() => {
                toast.style.animation = 'slideDownFade 0.3s';
                setTimeout(() => toast.remove(), 300);
            }, duration);
        }

        // ============================================
        // Mobile Helpers
        // ============================================

        isMobile() {
            return window.innerWidth <= 768;
        }

        closeSidebarOnMobile() {
            if (!this.isMobile()) return;
            
            const sidebar = document.querySelector('.sidebar');
            const toggleBtn = document.querySelector('.toggle-sidebar');
            
            if (sidebar && !sidebar.classList.contains('hidden')) {
                sidebar.classList.add('hidden');
            }
            
            if (toggleBtn && !toggleBtn.classList.contains('sidebar-hidden')) {
                toggleBtn.classList.add('sidebar-hidden');
                toggleBtn.setAttribute('aria-label', 'Show sidebar');
            }
        }

        showMobileControls() {
            if (!this.isMobile()) return;
            
            const controls = document.getElementById('mobile-route-controls');
            if (controls) {
                controls.style.display = 'flex';
            }
        }

        hideMobileControls() {
            const controls = document.getElementById('mobile-route-controls');
            if (controls) {
                controls.style.display = 'none';
            }
        }

        // ============================================
        // Utilities
        // ============================================

        escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        }
    }

    // Export to global scope
    window.RouteUI = RouteUI;

})();

// Add animations to document
const style = document.createElement('style');
style.textContent = `
    @keyframes slideUpFade {
        from {
            opacity: 0;
            transform: translateX(-50%) translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }
    }
    
    @keyframes slideDownFade {
        from {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }
        to {
            opacity: 0;
            transform: translateX(-50%) translateY(20px);
        }
    }
`;
document.head.appendChild(style);
