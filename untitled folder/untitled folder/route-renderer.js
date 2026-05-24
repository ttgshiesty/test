// Arc Raiders Hub - Route Renderer
// Handles Three.js rendering of routes (waypoints and lines)
(function () {
    'use strict';

    class RouteRenderer {
        constructor(scene, routeManager, requestRenderFn) {
            this.scene = scene;
            this.routeManager = routeManager;
            this.requestRender = requestRenderFn || (() => {}); // Callback to request render
            this.routeObjects = new Map(); // routeId -> { waypoints: [], lines: [] }
            
            // Visual configuration
            this.waypointInnerRadius = 15;
            this.waypointOuterRadius = 20;
            this.waypointSegments = 32;
            this.waypointZIndex = 50; // Above markers (z=10) but below camera minimum
            this.lineZIndex = 49;
            
            // Navigation mode styling
            this.currentWaypointScale = 1.3;
            this.previousWaypointOpacity = 0.5;
            
            // Waypoint editing state
            this.isDraggingWaypoint = false;
            this.draggedWaypoint = null;
            this.draggedRouteId = null;
            this.draggedWaypointIndex = -1;
        }

        // ============================================
        // Main Rendering Methods
        // ============================================

        renderRoute(routeId) {
            const route = this.routeManager.getRoute(routeId);
            if (!route || !route.visible) {
                this.clearRoute(routeId);
                return;
            }

            // Clear existing visuals
            this.clearRoute(routeId);

            if (route.waypoints.length === 0) return;

            const objects = {
                waypoints: [],
                lines: [],
                labels: []
            };

            // Render waypoints and lines
            for (let i = 0; i < route.waypoints.length; i++) {
                const waypoint = route.waypoints[i];
                const color = this.routeManager.calculateWaypointColor(
                    i,
                    route.waypoints.length,
                    route.startColor,
                    route.endColor
                );

                // Create waypoint ring
                const waypointMesh = this.createWaypointRing(
                    waypoint.x,
                    waypoint.y,
                    color,
                    i + 1 // Display 1-indexed
                );
                // Set route metadata
                waypointMesh.userData.routeId = routeId;
                waypointMesh.userData.waypointIndex = i;
                
                objects.waypoints.push(waypointMesh);
                this.scene.add(waypointMesh);

                // Create line to next waypoint
                if (i < route.waypoints.length - 1) {
                    const nextWaypoint = route.waypoints[i + 1];
                    const lineMesh = this.createRouteLine(
                        waypoint.x,
                        waypoint.y,
                        nextWaypoint.x,
                        nextWaypoint.y,
                        color
                    );
                    objects.lines.push(lineMesh);
                    this.scene.add(lineMesh);
                }
            }

            this.routeObjects.set(routeId, objects);
            
            // Request render after route changes
            this.requestRender();
        }

        renderNavigationMode(routeId) {
            const route = this.routeManager.getRoute(routeId);
            if (!route || !this.routeManager.isNavigating) {
                this.renderRoute(routeId);
                return;
            }

            // Clear existing visuals
            this.clearRoute(routeId);

            const objects = {
                waypoints: [],
                lines: [],
                labels: []
            };

            const visibleWaypoints = this.routeManager.getVisibleWaypointsForNavigation();
            const currentGlobalIndex = this.routeManager.navigationIndex;

            // Render only visible waypoints (current + future)
            for (let i = 0; i < visibleWaypoints.length; i++) {
                const waypoint = visibleWaypoints[i];
                const globalIndex = currentGlobalIndex + i; // Actual index in the full route
                const color = this.routeManager.calculateWaypointColor(
                    globalIndex,
                    route.waypoints.length,
                    route.startColor,
                    route.endColor
                );

                // Determine if this is current waypoint (first in visible list)
                const isCurrent = i === 0;
                const scale = isCurrent ? this.currentWaypointScale : 1.0;
                const opacity = 1.0; // All visible waypoints are fully opaque

                // Create waypoint ring
                const waypointMesh = this.createWaypointRing(
                    waypoint.x,
                    waypoint.y,
                    color,
                    globalIndex + 1, // Display actual waypoint number (1-indexed)
                    scale,
                    opacity
                );
                objects.waypoints.push(waypointMesh);
                this.scene.add(waypointMesh);

                // Create line to next waypoint (if visible)
                if (i < visibleWaypoints.length - 1) {
                    const nextWaypoint = visibleWaypoints[i + 1];
                    const lineMesh = this.createRouteLine(
                        waypoint.x,
                        waypoint.y,
                        nextWaypoint.x,
                        nextWaypoint.y,
                        color,
                        opacity
                    );
                    objects.lines.push(lineMesh);
                    this.scene.add(lineMesh);
                }
            }

            this.routeObjects.set(routeId, objects);
            this.requestRender();
        }

        renderAllRoutes() {
            const routes = this.routeManager.routes;
            routes.forEach(route => {
                if (route.visible) {
                    if (this.routeManager.isNavigating && route.id === this.routeManager.currentRouteId) {
                        this.renderNavigationMode(route.id);
                    } else {
                        this.renderRoute(route.id);
                    }
                }
            });
            this.requestRender();
        }

        // ============================================
        // Waypoint Creation
        // ============================================

        createWaypointRing(x, y, colorHex, number, scale = 1.0, opacity = 1.0) {
            const group = new THREE.Group();

            // Create ring (doughnut shape)
            const ringGeometry = new THREE.RingGeometry(
                this.waypointInnerRadius * scale,
                this.waypointOuterRadius * scale,
                this.waypointSegments
            );

            const ringMaterial = new THREE.MeshBasicMaterial({
                color: new THREE.Color(colorHex),
                transparent: true,
                opacity: 0.8 * opacity,
                side: THREE.DoubleSide,
                depthTest: false,
                depthWrite: false
            });

            const ring = new THREE.Mesh(ringGeometry, ringMaterial);
            ring.position.set(0, 0, 0);
            ring.renderOrder = 1000 + this.waypointZIndex;

            group.add(ring);

            // Create number label using canvas texture
            const label = this.createNumberLabel(number, colorHex, scale);
            label.position.set(0, 0, 1);
            group.add(label);

            // Position the group
            group.position.set(x, y, this.waypointZIndex);

            // Store metadata
            group.userData = {
                type: 'route-waypoint',
                number: number,
                routeId: this.currentRouteId, // Will be set when rendering
                waypointIndex: number - 1 // 0-indexed
            };

            return group;
        }

        createNumberLabel(number, colorHex, scale = 1.0) {
            const canvas = document.createElement('canvas');
            const size = 64;
            canvas.width = size;
            canvas.height = size;

            const ctx = canvas.getContext('2d');
            ctx.fillStyle = colorHex;
            ctx.font = `bold ${size * 0.6}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(number.toString(), size / 2, size / 2);

            const texture = new THREE.CanvasTexture(canvas);
            const material = new THREE.SpriteMaterial({
                map: texture,
                transparent: true,
                depthTest: false,
                depthWrite: false
            });

            const sprite = new THREE.Sprite(material);
            sprite.scale.set(25 * scale, 25 * scale, 1);
            sprite.renderOrder = 1000 + this.waypointZIndex + 1;

            return sprite;
        }

        // ============================================
        // Line Creation
        // ============================================

        createRouteLine(x1, y1, x2, y2, colorHex, opacity = 1.0) {
            // Calculate line properties
            const dx = x2 - x1;
            const dy = y2 - y1;
            const fullLength = Math.sqrt(dx * dx + dy * dy);
            const angle = Math.atan2(dy, dx);

            // Shorten line to avoid overlapping with waypoint rings
            const shortenAmount = this.waypointOuterRadius;
            const shortenedLength = Math.max(0, fullLength - 2 * shortenAmount);

            if (shortenedLength <= 0) return new THREE.Group(); // Too short

            // Calculate shortened start and end positions
            const unitX = dx / fullLength;
            const unitY = dy / fullLength;

            const actualStartX = x1 + unitX * shortenAmount;
            const actualStartY = y1 + unitY * shortenAmount;
            const actualEndX = x2 - unitX * shortenAmount;
            const actualEndY = y2 - unitY * shortenAmount;

            // Center point of the line
            const centerX = (actualStartX + actualEndX) / 2;
            const centerY = (actualStartY + actualEndY) / 2;

            // Create rectangle mesh for thick line (use thickness from routeManager)
            const lineThickness = this.routeManager.getLineThickness();
            const geometry = new THREE.PlaneGeometry(shortenedLength, lineThickness);
            const material = new THREE.MeshBasicMaterial({
                color: new THREE.Color(colorHex),
                transparent: true,
                opacity: 0.7 * opacity,
                depthTest: false,
                depthWrite: false
            });

            const line = new THREE.Mesh(geometry, material);
            line.position.set(centerX, centerY, this.lineZIndex);
            line.rotation.z = angle;
            line.renderOrder = 1000 + this.lineZIndex;

            line.userData = {
                type: 'route-line'
            };

            return line;
        }

        // ============================================
        // Cleanup Methods
        // ============================================

        clearRoute(routeId) {
            const objects = this.routeObjects.get(routeId);
            if (!objects) return;

            // Remove waypoints
            objects.waypoints.forEach(wp => {
                if (wp.parent) {
                    wp.parent.remove(wp);
                }
                // Dispose geometries and materials
                wp.traverse(child => {
                    if (child.geometry) child.geometry.dispose();
                    if (child.material) {
                        if (Array.isArray(child.material)) {
                            child.material.forEach(m => m.dispose());
                        } else {
                            child.material.dispose();
                        }
                    }
                });
            });

            // Remove lines
            objects.lines.forEach(line => {
                if (line.parent) {
                    line.parent.remove(line);
                }
                if (line.geometry) line.geometry.dispose();
                if (line.material) line.material.dispose();
            });

            this.routeObjects.delete(routeId);
            
            // Request render to update display
            this.requestRender();
        }

        clearAllRoutes() {
            this.routeObjects.forEach((_, routeId) => {
                this.clearRoute(routeId);
            });
            this.routeObjects.clear();
        }

        // ============================================
        // Update Methods (for animations/changes)
        // ============================================

        updateRouteVisibility(routeId) {
            const route = this.routeManager.getRoute(routeId);
            if (!route) return;

            if (route.visible) {
                this.renderRoute(routeId);
            } else {
                this.clearRoute(routeId);
                this.requestRender();
            }
        }

        updateNavigationDisplay() {
            if (!this.routeManager.isNavigating) return;
            this.renderNavigationMode(this.routeManager.currentRouteId);
        }

        // ============================================
        // Configuration Updates
        // ============================================

        setWaypointSize(innerRadius, outerRadius) {
            this.waypointInnerRadius = innerRadius;
            this.waypointOuterRadius = outerRadius;
            this.renderAllRoutes(); // Re-render with new size
        }

        setLineThickness(thickness) {
            this.routeManager.setLineThickness(thickness);
            this.renderAllRoutes(); // Re-render with new thickness
        }
    }

    // Export to global scope
    window.RouteRenderer = RouteRenderer;

})();
