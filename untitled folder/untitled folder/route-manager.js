// Arc Raiders Hub - Route Planning System
// Handles manual route creation, editing, and automatic route generation
(function () {
    'use strict';

    class RouteManager {
        constructor(mapName) {
            this.mapName = mapName;
            this.routes = [];
            this.activeRoute = null;
            this.currentRouteId = null;
            this.navigationIndex = 0;
            this.isNavigating = false;
            this.maxRoutes = 5; // Free tier limit
            this.storageKey = `arc_routes_${mapName}`;
            
            // Route creation state
            this.isCreatingRoute = false;
            this.tempRoute = null;
            
            // Visual objects
            this.routeObjects = new Map(); // routeId -> { waypoints: [], lines: [] }
            
            this.load();
        }

        // ============================================
        // Storage Operations
        // ============================================

        load() {
            try {
                const stored = localStorage.getItem(this.storageKey);
                if (stored) {
                    const data = JSON.parse(stored);
                    this.routes = data.routes || [];
                    this.maxRoutes = data.maxRoutes || 5;
                }
            } catch (error) {
                console.error('Error loading routes:', error);
                this.routes = [];
            }
        }

        save() {
            try {
                const data = {
                    routes: this.routes,
                    maxRoutes: this.maxRoutes
                };
                localStorage.setItem(this.storageKey, JSON.stringify(data));
                return true;
            } catch (error) {
                console.error('Error saving routes:', error);
                if (error.name === 'QuotaExceededError') {
                    alert('Storage quota exceeded. Please delete some routes.');
                }
                return false;
            }
        }

        // ============================================
        // Route CRUD Operations
        // ============================================

        canCreateRoute() {
            return this.routes.length < this.maxRoutes;
        }

        createRoute(name, startColor = '#ff9500', endColor = '#00d2ff') {
            if (!this.canCreateRoute()) {
                alert(`Maximum ${this.maxRoutes} routes allowed. Delete a route to create a new one.`);
                return null;
            }

            const route = {
                id: `route_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                name: name || `Route ${this.routes.length + 1}`,
                mapName: this.mapName,
                waypoints: [],
                startColor: startColor,
                endColor: endColor,
                comment: '', // User comment/description
                visible: true,
                created: Date.now(),
                modified: Date.now()
            };

            this.routes.push(route);
            this.save();
            return route;
        }

        getRoute(routeId) {
            return this.routes.find(r => r.id === routeId);
        }

        updateRoute(routeId, updates) {
            const route = this.getRoute(routeId);
            if (!route) return false;

            Object.assign(route, updates);
            route.modified = Date.now();
            this.save();
            return true;
        }

        deleteRoute(routeId) {
            const index = this.routes.findIndex(r => r.id === routeId);
            if (index === -1) return false;

            this.routes.splice(index, 1);
            
            // Clean up visuals if this route is displayed
            if (this.routeObjects.has(routeId)) {
                this.clearRouteVisuals(routeId);
            }
            
            if (this.currentRouteId === routeId) {
                this.currentRouteId = null;
                this.isNavigating = false;
            }

            this.save();
            return true;
        }

        toggleRouteVisibility(routeId) {
            const route = this.getRoute(routeId);
            if (!route) return false;

            route.visible = !route.visible;
            this.save();
            return route.visible;
        }

        setLineThickness(thickness) {
            const clamped = Math.max(1, Math.min(20, thickness)); // Clamp between 1-20
            localStorage.setItem('arc_global_line_thickness', clamped);
            return clamped;
        }

        getLineThickness() {
            const stored = localStorage.getItem('arc_global_line_thickness');
            return stored ? parseInt(stored) : 4; // Default 4
        }

        // ============================================
        // Waypoint Operations
        // ============================================

        addWaypoint(routeId, x, y) {
            const route = this.getRoute(routeId);
            if (!route) return false;

            const waypoint = {
                x: x,
                y: y,
                order: route.waypoints.length
            };

            route.waypoints.push(waypoint);
            route.modified = Date.now();
            this.save();
            return waypoint;
        }

        removeLastWaypoint(routeId) {
            const route = this.getRoute(routeId);
            if (!route || route.waypoints.length === 0) return null;

            const removed = route.waypoints.pop();
            route.modified = Date.now();
            this.save();
            return removed;
        }

        clearWaypoints(routeId) {
            const route = this.getRoute(routeId);
            if (!route) return false;

            route.waypoints = [];
            route.modified = Date.now();
            this.save();
            return true;
        }

        // ============================================
        // Route Creation Mode
        // ============================================

        startCreating(routeConfig) {
            if (this.isCreatingRoute) return false;

            this.tempRoute = this.createRoute(
                routeConfig.name,
                routeConfig.startColor,
                routeConfig.endColor
            );

            if (!this.tempRoute) return false;

            // Set comment if provided
            if (routeConfig.comment) {
                this.tempRoute.comment = routeConfig.comment;
            }

            this.isCreatingRoute = true;
            this.activeRoute = this.tempRoute;
            this.save(); // Save with comment
            return true;
        }

        addWaypointToActiveRoute(x, y) {
            if (!this.isCreatingRoute || !this.activeRoute) return null;
            return this.addWaypoint(this.activeRoute.id, x, y);
        }

        undoLastWaypoint() {
            if (!this.isCreatingRoute || !this.activeRoute) return null;
            return this.removeLastWaypoint(this.activeRoute.id);
        }

        finishCreating() {
            if (!this.isCreatingRoute || !this.activeRoute) return null;

            // Validate route has at least 2 waypoints
            if (this.activeRoute.waypoints.length < 2) {
                alert('Route must have at least 2 waypoints');
                return null;
            }

            const completed = this.activeRoute;
            this.isCreatingRoute = false;
            this.activeRoute = null;
            return completed;
        }

        cancelCreating() {
            if (!this.isCreatingRoute || !this.activeRoute) return;

            // Delete the temporary route
            this.deleteRoute(this.activeRoute.id);
            this.isCreatingRoute = false;
            this.activeRoute = null;
        }

        // ============================================
        // Route Navigation
        // ============================================

        startNavigation(routeId) {
            const route = this.getRoute(routeId);
            if (!route || route.waypoints.length === 0) return false;

            this.currentRouteId = routeId;
            this.navigationIndex = 0;
            this.isNavigating = true;
            return true;
        }

        stopNavigation() {
            this.currentRouteId = null;
            this.navigationIndex = 0;
            this.isNavigating = false;
        }

        nextWaypoint() {
            const route = this.getRoute(this.currentRouteId);
            if (!route || !this.isNavigating) return null;

            if (this.navigationIndex < route.waypoints.length - 1) {
                this.navigationIndex++;
                return this.getCurrentWaypoint();
            }
            return null; // At end
        }

        previousWaypoint() {
            const route = this.getRoute(this.currentRouteId);
            if (!route || !this.isNavigating) return null;

            if (this.navigationIndex > 0) {
                this.navigationIndex--;
                return this.getCurrentWaypoint();
            }
            return null; // At start
        }

        getCurrentWaypoint() {
            const route = this.getRoute(this.currentRouteId);
            if (!route || !this.isNavigating) return null;

            return {
                waypoint: route.waypoints[this.navigationIndex],
                index: this.navigationIndex,
                total: route.waypoints.length
            };
        }

        getVisibleWaypointsForNavigation() {
            const route = this.getRoute(this.currentRouteId);
            if (!route || !this.isNavigating) return [];

            // Return current and all future waypoints (what's left in the route)
            return route.waypoints.slice(this.navigationIndex);
        }

        // ============================================
        // Visual Rendering Helpers
        // ============================================

        calculateWaypointColor(waypointIndex, totalWaypoints, startColor, endColor) {
            if (totalWaypoints <= 1) return startColor;
            
            const progress = waypointIndex / (totalWaypoints - 1);
            return this.interpolateColor(startColor, endColor, progress);
        }

        interpolateColor(color1, color2, progress) {
            const c1 = this.hexToRgb(color1);
            const c2 = this.hexToRgb(color2);

            const r = Math.round(c1.r + (c2.r - c1.r) * progress);
            const g = Math.round(c1.g + (c2.g - c1.g) * progress);
            const b = Math.round(c1.b + (c2.b - c1.b) * progress);

            return this.rgbToHex(r, g, b);
        }

        hexToRgb(hex) {
            const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
            return result ? {
                r: parseInt(result[1], 16),
                g: parseInt(result[2], 16),
                b: parseInt(result[3], 16)
            } : { r: 255, g: 149, b: 0 };
        }

        rgbToHex(r, g, b) {
            return '#' + [r, g, b].map(x => {
                const hex = x.toString(16);
                return hex.length === 1 ? '0' + hex : hex;
            }).join('');
        }

        // ============================================
        // Visual Management (Three.js objects)
        // ============================================

        clearRouteVisuals(routeId) {
            const objects = this.routeObjects.get(routeId);
            if (!objects) return;

            // Remove all visual objects from scene
            // (Will be called from three-map.js with scene reference)
            this.routeObjects.delete(routeId);
        }

        clearAllVisuals() {
            this.routeObjects.clear();
        }

        // ============================================
        // Export/Import (for debugging)
        // ============================================

        exportRoute(routeId) {
            const route = this.getRoute(routeId);
            if (!route) return null;

            return JSON.stringify(route, null, 2);
        }

        importRoute(jsonString) {
            try {
                const route = JSON.parse(jsonString);
                
                // Validate structure
                if (!route.name || !route.waypoints || !Array.isArray(route.waypoints)) {
                    throw new Error('Invalid route format');
                }

                // Generate new ID and timestamps
                route.id = `route_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                route.mapName = this.mapName;
                route.created = Date.now();
                route.modified = Date.now();

                if (!this.canCreateRoute()) {
                    alert(`Maximum ${this.maxRoutes} routes allowed.`);
                    return null;
                }

                this.routes.push(route);
                this.save();
                return route;
            } catch (error) {
                console.error('Error importing route:', error);
                alert('Invalid route format');
                return null;
            }
        }

        exportAllRoutes() {
            return JSON.stringify({
                mapName: this.mapName,
                routes: this.routes,
                exportDate: new Date().toISOString()
            }, null, 2);
        }

        clearAllRoutes() {
            if (!confirm('Delete all routes? This cannot be undone.')) return false;
            
            this.routes.forEach(route => {
                this.clearRouteVisuals(route.id);
            });
            
            this.routes = [];
            this.save();
            return true;
        }
    }

    // Export to global scope
    window.RouteManager = RouteManager;

})();
