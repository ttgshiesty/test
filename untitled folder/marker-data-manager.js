/**
 * Marker Data Manager
 * Handles loading, parsing, and managing marker data from dam-markers-full.json
 */

class MarkerDataManager {
    constructor() {
        this.data = null;
        this.markers = [];
        this.categories = [];
        this.categoryCounts = {};
        this.categoryColors = this.initializeCategoryColors();
    }

    /**
     * Initialize default colors for each category
     * Returns a map of category -> color
     */
    initializeCategoryColors() {
        return {
            // Major Locations - Purple shades
            'victory-ridge': '#9333ea',
            'the-dam': '#7c3aed',
            'red-lakes': '#6d28d9',
            'formicai-hills': '#5b21b6',
            'swamp': '#4c1d95',

            // Extraction Points - Green shades
            'sunroof-hatch': '#22c55e',
            'good-old-baron-s-hatch': '#16a34a',
            'red-lakes-hatch': '#15803d',
            'pump-house-hatch': '#166534',
            'central-swamp-lift': '#14532d',
            'water-treatment-elevator': '#22c55e',
            'red-lakes-balcony-lift': '#16a34a',
            'north-complex-elevator': '#15803d',
            'hatch-extract': '#22c55e',
            'roof-hatch': '#16a34a',
            'drawbridge': '#15803d',

            // Loot Containers - Orange/Amber shades
            'raider-cache': '#f59e0b',
            'first-wave-cache': '#f59e0b',
            'metal-crate': '#d97706',
            'weapon-case': '#b45309',
            'ammo-case': '#92400e',
            'grenade-case': '#78350f',
            'field-crate': '#78350f',
            'field-depot': '#f59e0b',
            'electrical-box': '#ea580c',
            'security-locker': '#c2410c',
            'trailer': '#9a3412',
            'car': '#7c2d12',
            'bus': '#7c2d12',
            'shipping-container': '#9a3412',
            'generator': '#f97316',
            'search': '#fb923c',
            'search-electrical': '#fb923c',
            'toolbox': '#fdba74',
            'suitcase': '#fed7aa',
            'drawers': '#ffedd5',
            'loose-loot': '#fbbf24',
            'loose-loot-electrical': '#f59e0b',
            'loose-loot-medical': '#ef4444',
            'garbage-bins': '#d97706',
            'fridge': '#b45309',
            'cupboard': '#92400e',
            'cupboards': '#92400e',
            'medical-bag': '#ef4444',
            'lockers': '#dc2626',
            'nest': '#06b6d4',

            // ARC Enemies - Red shades
            'arc-wasp-husk': '#dc2626',
            'arc-rocketeer-husk': '#b91c1c',
            'arc-baron-husk': '#991b1b',
            'arc-courier': '#f87171',
            'arc-probe': '#fca5a5',

            // Nature/Resources - Green shades
            'mushroom': '#84cc16',
            'great-mullein': '#65a30d',
            'prickly-pear': '#4d7c0f',
            'agave': '#3f6212',
            'apricot': '#365314',
            'lemon': '#facc15',
            'moss-fertilizer-farm': '#84cc16',
            'moss': '#84cc16',
            'fertilizer': '#84cc16',

            // Utilities & Navigation - Blue shades
            'ladder': '#3b82f6',
            'supply-call-station': '#2563eb',
            'zipline-elevator': '#1d4ed8',
            'zipline': '#1e40af',
            'arc-sentinel': '#1e3a8a',
            'turret': '#172554',
            'camera': '#0ea5e9',
            'metal-detector': '#0284c7',
            'metal-detectors': '#0284c7',
            'scissor-lift': '#0369a1',
            'shutters': '#6366f1',

            // Keys - Yellow/Gold
            'dam-staff-room-key': '#eab308',
            'dam-testing-annex-key': '#ca8a04',
            'key': '#eab308',

            // Events & Special - Cyan
            'harvester-event': '#06b6d4',
            'raider-camp': '#0891b2',
            'raider-spawn': '#14b8a6',
            'info': '#94a3b8',
            'fuel-cell': "#a855f7",
            'mine': '#aa0000',
            'arc-assesor': '#000000',
            'combat-supplies': '#ffffff',
            'ship-model': '#ffffff'
        };
    }

    /**
     * Generate a unique hash ID for a marker
     */
    generateMarkerId(marker) {
        const str = `${marker.category}-${marker.x}-${marker.y}`;
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32bit integer
        }
        return `marker-${Math.abs(hash).toString(36)}`;
    }

    /**
     * Load marker data from JSON file
     */
    async load(url = '/data/dam-markers-processed.json', mapConfig = null) {
        try {
            // Determine which obfuscated data variable to check
            let obfuscatedData = null;
            
            if (mapConfig && mapConfig.obfuscatedVarName) {
                // Use config-provided variable name (new modular approach)
                const varName = `${mapConfig.obfuscatedVarName}_data`;
                obfuscatedData = window[varName];
                
                if (obfuscatedData) {
                    console.log(`Loading marker data from obfuscated source: ${varName}`);
                }
            } else {
                // Fallback: try to auto-detect from URL (legacy support)
                const filename = url.split('/').pop().replace('.json', '').replace(/-/g, '_');
                const varName = `${filename}_data`;
                obfuscatedData = window[varName];
                
                if (obfuscatedData) {
                    console.log(`Loading marker data from obfuscated source (auto-detected): ${varName}`);
                }
            }
            
            // Check if obfuscated data is available in window (production)
            if (obfuscatedData) {
                this.data = obfuscatedData;
                this.processData();
                return true;
            }
            
            // Fall back to fetching JSON (development)
            console.log('Loading marker data from JSON file');
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Failed to load marker data: ${response.status}`);
            }
            
            this.data = await response.json();
            this.processData();
            return true;
        } catch (error) {
            console.error('Error loading marker data:', error);
            return false;
        }
    }

    /**
     * Process raw data and add IDs, remove unnecessary fields
     */
    processData() {
        // Support both 'allMarkers' and 'markers' for flexibility
        const rawMarkers = this.data.allMarkers || this.data.markers || [];
        
        if (!this.data || !Array.isArray(rawMarkers)) {
            throw new Error('Invalid marker data structure');
        }

        // If no markers, just set empty arrays
        if (rawMarkers.length === 0) {
            this.markers = [];
            this.categories = [];
            this.categoryCounts = {};
            return;
        }

        // Process markers: add IDs, remove className, keep only essential fields
        // Also compute categories from actual marker data (more reliable than JSON metadata)
        const categoriesSet = new Set();
        const counts = {};
        
        this.markers = rawMarkers.map(marker => {
            const category = marker.category;
            categoriesSet.add(category);
            counts[category] = (counts[category] || 0) + 1;
            
            const processed = {
                // Preserve existing ID if present, otherwise generate new one
                id: marker.id || this.generateMarkerId(marker),
                x: marker.x,
                y: marker.y,
                category: category,
                icon: marker.icon,
                color: this.categoryColors[category] || '#6b7280' // Default gray
            };
            // Preserve optional fields if present
            if (marker.comment) processed.comment = marker.comment;
            if (marker.image) processed.image = marker.image;
            if (marker.title) processed.title = marker.title;
            if (marker.level) processed.level = marker.level; // For multi-floor maps
            if (marker.zoomLevels) processed.zoomLevels = marker.zoomLevels;
            if (marker.fontSize) processed.fontSize = marker.fontSize;
            if (marker.labelScale) processed.labelScale = marker.labelScale;
            if (marker.linkedMarkers) processed.linkedMarkers = marker.linkedMarkers;
            if (marker.description) processed.description = marker.description;
            if (marker.eventConditions) processed.eventConditions = marker.eventConditions;
            if (marker.submittedBy) processed.submittedBy = marker.submittedBy;
            if (marker.submitterName) processed.submitterName = marker.submitterName;
            if (marker.editedBy) processed.editedBy = marker.editedBy;
            if (marker.editedByName) processed.editedByName = marker.editedByName;
            if (marker.sourceId) processed.sourceId = marker.sourceId;
            return processed;
        });

        // Merge declared categories (supports 0-count entries for upcoming content)
        if (Array.isArray(this.data.categories)) {
            this.data.categories.forEach(cat => categoriesSet.add(cat));
        }
        this.categories = Array.from(categoriesSet).sort();
        this.categoryCounts = counts;
    }

    /**
     * Get all markers
     */
    getAllMarkers() {
        return this.markers;
    }

    /**
     * Get markers by category
     */
    getMarkersByCategory(category) {
        return this.markers.filter(m => m.category === category);
    }

    /**
     * Get marker by ID
     */
    getMarkerById(id) {
        return this.markers.find(m => m.id === id);
    }

    /**
     * Add a new marker
     */
    addMarker(x, y, category, icon = null) {
        const newMarker = {
            id: this.generateMarkerId({ category, x, y }),
            x,
            y,
            category,
            icon,
            color: this.categoryColors[category] || '#6b7280'
        };

        this.markers.push(newMarker);
        
        // Update category count
        if (this.categoryCounts[category]) {
            this.categoryCounts[category]++;
        } else {
            this.categoryCounts[category] = 1;
            this.categories.push(category);
        }

        return newMarker;
    }

    /**
     * Remove a marker by ID
     */
    removeMarker(id) {
        const index = this.markers.findIndex(m => m.id === id);
        if (index === -1) return false;

        const marker = this.markers[index];
        this.markers.splice(index, 1);

        // Update category count
        if (this.categoryCounts[marker.category]) {
            this.categoryCounts[marker.category]--;
            if (this.categoryCounts[marker.category] === 0) {
                delete this.categoryCounts[marker.category];
                const catIndex = this.categories.indexOf(marker.category);
                if (catIndex > -1) {
                    this.categories.splice(catIndex, 1);
                }
            }
        }

        return true;
    }

    /**
     * Update a marker
     */
    updateMarker(id, updates) {
        const marker = this.getMarkerById(id);
        if (!marker) return false;

        // If category is changing, update counts
        if (updates.category && updates.category !== marker.category) {
            const oldCategory = marker.category;
            
            // Decrease old category count
            if (this.categoryCounts[oldCategory]) {
                this.categoryCounts[oldCategory]--;
                if (this.categoryCounts[oldCategory] === 0) {
                    delete this.categoryCounts[oldCategory];
                    const catIndex = this.categories.indexOf(oldCategory);
                    if (catIndex > -1) {
                        this.categories.splice(catIndex, 1);
                    }
                }
            }

            // Increase new category count
            if (this.categoryCounts[updates.category]) {
                this.categoryCounts[updates.category]++;
            } else {
                this.categoryCounts[updates.category] = 1;
                this.categories.push(updates.category);
            }

            // Update color
            updates.color = this.categoryColors[updates.category] || '#6b7280';
        }

        Object.assign(marker, updates);
        return true;
    }

    /**
     * Get all categories
     */
    getCategories() {
        return this.categories;
    }

    /**
     * Get category counts
     */
    getCategoryCounts() {
        return this.categoryCounts;
    }

    /**
     * Remove disabled categories from markers
     */
    removeDisabledCategories(disabledCategories) {
        // Filter out markers with disabled categories
        this.markers = this.markers.filter(m => !disabledCategories.includes(m.category));
        
        // Update categories and counts
        disabledCategories.forEach(cat => {
            const catIndex = this.categories.indexOf(cat);
            if (catIndex > -1) {
                this.categories.splice(catIndex, 1);
            }
            delete this.categoryCounts[cat];
        });
    }

    /**
     * Get color for a category
     */
    getCategoryColor(category) {
        return this.categoryColors[category] || '#6b7280';
    }

    /**
     * Set color for a category
     */
    setCategoryColor(category, color) {
        this.categoryColors[category] = color;
        // Update all markers of this category
        this.markers.forEach(marker => {
            if (marker.category === category) {
                marker.color = color;
            }
        });
    }

    /**
     * Export data to JSON format
     */
    exportToJSON() {
        return {
            totalMarkers: this.markers.length,
            categories: this.categories,
            categoryCounts: this.categoryCounts,
            categoryColors: this.categoryColors,
            allMarkers: this.markers
        };
    }

    /**
     * Save data to file (for download)
     */
    downloadJSON(filename = 'dam-markers-export.json') {
        const data = this.exportToJSON();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    }

    /**
     * Filter markers by multiple criteria
     */
    filterMarkers(criteria) {
        return this.markers.filter(marker => {
            if (criteria.categories && !criteria.categories.includes(marker.category)) {
                return false;
            }
            if (criteria.minX !== undefined && marker.x < criteria.minX) {
                return false;
            }
            if (criteria.maxX !== undefined && marker.x > criteria.maxX) {
                return false;
            }
            if (criteria.minY !== undefined && marker.y < criteria.minY) {
                return false;
            }
            if (criteria.maxY !== undefined && marker.y > criteria.maxY) {
                return false;
            }
            return true;
        });
    }

    /**
     * Get statistics
     */
    getStats() {
        return {
            totalMarkers: this.markers.length,
            totalCategories: this.categories.length,
            categoryCounts: this.categoryCounts,
            mostCommonCategory: Object.entries(this.categoryCounts)
                .sort((a, b) => b[1] - a[1])[0]
        };
    }
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = MarkerDataManager;
}
