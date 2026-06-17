// JavaScript Application Logic for BigQuery Release Hub

// State
let releaseNotes = [];
let selectedUpdate = null;
let currentFilters = {
    search: '',
    category: 'all'
};

// DOM Elements
let el = {};

function initDOMElements() {
    el = {
        themeToggle: document.getElementById('theme-toggle'),
        refreshBtn: document.getElementById('refresh-btn'),
        refreshIcon: document.getElementById('refresh-icon'),
        searchInput: document.getElementById('search-input'),
        clearSearch: document.getElementById('clear-search'),
        categoryFilters: document.getElementById('category-filters'),
        feedStatus: document.getElementById('feed-status'),
        statusText: document.getElementById('status-text'),
        cacheBadge: document.getElementById('cache-badge'),
        feedLoader: document.getElementById('feed-loader'),
        releaseTimeline: document.getElementById('release-timeline'),
        emptyState: document.getElementById('empty-state'),
        resetFiltersBtn: document.getElementById('reset-filters-btn'),
        
        // Tweet Panel
        tweetPanel: document.getElementById('tweet-panel'),
        selectedCount: document.getElementById('selected-count'),
        tweetTextarea: document.getElementById('tweet-textarea'),
        charCount: document.getElementById('char-count'),
        tweetSourceLink: document.getElementById('tweet-source-link'),
        tweetBtn: document.getElementById('tweet-btn'),
        clearSelectionBtn: document.getElementById('clear-selection-btn')
    };
}

// Initialize application on load
window.addEventListener('DOMContentLoaded', () => {
    initDOMElements();
    setupTheme();
    setupEventListeners();
    fetchReleaseNotes(false);
});

// Theme setup (handles local storage preference)
function setupTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    if (savedTheme === 'light') {
        document.body.classList.remove('dark-mode');
        document.body.classList.add('light-mode');
    } else {
        document.body.classList.remove('light-mode');
        document.body.classList.add('dark-mode');
    }
}

function toggleTheme() {
    if (document.body.classList.contains('dark-mode')) {
        document.body.classList.remove('dark-mode');
        document.body.classList.add('light-mode');
        localStorage.setItem('theme', 'light');
    } else {
        document.body.classList.remove('light-mode');
        document.body.classList.add('dark-mode');
        localStorage.setItem('theme', 'dark');
    }
    // Refresh icons inside theme toggle if needed
    lucide.createIcons();
}

// Event Listeners
function setupEventListeners() {
    el.themeToggle.addEventListener('click', toggleTheme);
    
    el.refreshBtn.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });
    
    el.searchInput.addEventListener('input', (e) => {
        currentFilters.search = e.target.value.toLowerCase();
        el.clearSearch.style.display = currentFilters.search ? 'block' : 'none';
        applyFiltersAndRender();
    });
    
    el.clearSearch.addEventListener('click', () => {
        el.searchInput.value = '';
        currentFilters.search = '';
        el.clearSearch.style.display = 'none';
        applyFiltersAndRender();
    });
    
    el.resetFiltersBtn.addEventListener('click', resetFilters);
    
    // Tweet Panel Actions
    el.tweetTextarea.addEventListener('input', updateCharCount);
    el.clearSelectionBtn.addEventListener('click', deselectUpdate);
    el.tweetBtn.addEventListener('click', publishTweet);
}

// Fetch Release Notes from API
async function fetchReleaseNotes(bypassCache = false) {
    showLoader(true);
    deselectUpdate();
    
    // Rotate refresh icon during fetch
    el.refreshIcon.classList.remove('icon-spin-disabled');
    el.refreshIcon.classList.add('icon-spin');
    el.refreshBtn.disabled = true;
    
    const url = `/api/release-notes${bypassCache ? '?refresh=true' : ''}`;
    
    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Server returned code ${response.status}`);
        }
        
        const result = await response.json();
        releaseNotes = result.data || [];
        
        // Update status info
        updateFeedStatus(result);
        
        // Build category filters dynamically based on fetched content
        buildCategoryFilters();
        
        // Apply filters and render the cards
        applyFiltersAndRender();
        
    } catch (error) {
        console.error('Failed to fetch release notes:', error);
        el.statusText.textContent = `Failed to load notes: ${error.message}`;
        el.statusText.style.color = '#ef4444';
        el.releaseTimeline.innerHTML = '';
        el.emptyState.style.display = 'block';
    } finally {
        showLoader(false);
        el.refreshIcon.classList.remove('icon-spin');
        el.refreshIcon.classList.add('icon-spin-disabled');
        el.refreshBtn.disabled = false;
        lucide.createIcons();
    }
}

function showLoader(show) {
    if (show) {
        el.feedLoader.style.display = 'flex';
        el.releaseTimeline.style.display = 'none';
        el.emptyState.style.display = 'none';
    } else {
        el.feedLoader.style.display = 'none';
        el.releaseTimeline.style.display = 'block';
    }
}

function updateFeedStatus(result) {
    const formattedDate = new Date(result.last_updated * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    el.statusText.textContent = `Last fetched: ${formattedDate}`;
    el.statusText.style.color = 'var(--text-muted)';
    
    if (result.source.startsWith('cache')) {
        el.cacheBadge.style.display = 'inline-flex';
        el.cacheBadge.textContent = 'Cached';
    } else {
        el.cacheBadge.style.display = 'none';
    }
}

// Scan data and generate dynamic categories
function buildCategoryFilters() {
    const categories = new Set();
    releaseNotes.forEach(day => {
        day.updates.forEach(update => {
            if (update.type) {
                categories.add(update.type);
            }
        });
    });
    
    // Clear and rebuild filter buttons container
    el.categoryFilters.innerHTML = '';
    
    // Standard 'All' button
    const allBtn = document.createElement('button');
    allBtn.className = `filter-btn ${currentFilters.category === 'all' ? 'active' : ''}`;
    allBtn.setAttribute('data-category', 'all');
    allBtn.textContent = 'All';
    allBtn.addEventListener('click', () => setCategoryFilter('all'));
    el.categoryFilters.appendChild(allBtn);
    
    // Sorted category list
    const sortedCategories = Array.from(categories).sort();
    sortedCategories.forEach(cat => {
        const btn = document.createElement('button');
        btn.className = `filter-btn ${currentFilters.category === cat ? 'active' : ''}`;
        btn.setAttribute('data-category', cat);
        btn.textContent = cat;
        btn.addEventListener('click', () => setCategoryFilter(cat));
        el.categoryFilters.appendChild(btn);
    });
}

function setCategoryFilter(category) {
    currentFilters.category = category;
    
    // Update active visual state
    const buttons = el.categoryFilters.querySelectorAll('.filter-btn');
    buttons.forEach(btn => {
        if (btn.getAttribute('data-category') === category) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    
    applyFiltersAndRender();
}

function resetFilters() {
    el.searchInput.value = '';
    currentFilters.search = '';
    el.clearSearch.style.display = 'none';
    setCategoryFilter('all');
}

// Filtering and Rendering Pipeline
function applyFiltersAndRender() {
    const filtered = [];
    
    releaseNotes.forEach(day => {
        // Filter individual updates inside this day
        const matchingUpdates = day.updates.filter(update => {
            const matchesCategory = currentFilters.category === 'all' || 
                                    update.type.toLowerCase() === currentFilters.category.toLowerCase();
            const matchesSearch = !currentFilters.search || 
                                  update.type.toLowerCase().includes(currentFilters.search) || 
                                  update.text.toLowerCase().includes(currentFilters.search) || 
                                  day.date.toLowerCase().includes(currentFilters.search);
            return matchesCategory && matchesSearch;
        });
        
        if (matchingUpdates.length > 0) {
            filtered.push({
                ...day,
                updates: matchingUpdates
            });
        }
    });
    
    renderTimeline(filtered);
}

function renderTimeline(data) {
    if (data.length === 0) {
        el.releaseTimeline.style.display = 'none';
        el.emptyState.style.display = 'block';
        return;
    }
    
    el.releaseTimeline.style.display = 'block';
    el.emptyState.style.display = 'none';
    
    let timelineHTML = '';
    
    data.forEach((day, dayIndex) => {
        let updatesHTML = '';
        
        day.updates.forEach((update, updateIndex) => {
            const updateId = `update-${dayIndex}-${updateIndex}`;
            const typeLower = update.type ? update.type.toLowerCase() : 'general';
            const badgeClass = `type-${typeLower}`;
            
            // Check if this card is currently selected
            const isSelected = selectedUpdate && selectedUpdate.id === updateId;
            const cardSelectedClass = isSelected ? 'selected' : '';
            
            updatesHTML += `
                <div class="update-card ${cardSelectedClass}" data-id="${updateId}" id="${updateId}">
                    <div class="checkbox-column">
                        <div class="custom-checkbox">
                            <i data-lucide="check"></i>
                        </div>
                    </div>
                    <div class="card-content-area">
                        <div class="card-meta">
                            <span class="type-badge ${badgeClass}">${update.type || 'General'}</span>
                        </div>
                        <div class="update-body">
                            ${update.html}
                        </div>
                    </div>
                    <button class="quick-tweet-btn" title="Tweet this update" data-id="${updateId}">
                        <i data-lucide="twitter"></i>
                    </button>
                </div>
            `;
        });
        
        timelineHTML += `
            <div class="timeline-day">
                <div class="timeline-dot"></div>
                <div class="timeline-date-header">
                    <h3 class="timeline-date-title">${day.date}</h3>
                    <a href="${day.href}" target="_blank" rel="noopener noreferrer" class="timeline-date-link">
                        <span>Official Notes</span>
                        <i data-lucide="external-link" style="width: 12px; height: 12px;"></i>
                    </a>
                </div>
                <div class="updates-list">
                    ${updatesHTML}
                </div>
            </div>
        `;
    });
    
    el.releaseTimeline.innerHTML = timelineHTML;
    lucide.createIcons();
    
    // Add Click Listeners to Cards
    const cards = el.releaseTimeline.querySelectorAll('.update-card');
    cards.forEach(card => {
        card.addEventListener('click', (e) => {
            // If click was on the quick-tweet button, handle that specifically or trigger selection
            const quickTweet = e.target.closest('.quick-tweet-btn');
            const cardId = card.getAttribute('data-id');
            const dayIdx = parseInt(cardId.split('-')[1]);
            const updateIdx = parseInt(cardId.split('-')[2]);
            const targetDay = data[dayIdx];
            const targetUpdate = targetDay.updates[updateIdx];
            
            if (quickTweet) {
                e.stopPropagation(); // Don't trigger standard card select toggle
                triggerQuickTweet(targetUpdate, targetDay.date, targetDay.href);
            } else {
                toggleCardSelection(cardId, targetUpdate, targetDay.date, targetDay.href);
            }
        });
    });
}

// Card Selection Handlers
function toggleCardSelection(cardId, update, dateStr, sourceHref) {
    const cardElement = document.getElementById(cardId);
    
    // If it's already selected, deselect it
    if (selectedUpdate && selectedUpdate.id === cardId) {
        deselectUpdate();
        return;
    }
    
    // Remove selected style from any other card
    if (selectedUpdate) {
        const prevCard = document.getElementById(selectedUpdate.id);
        if (prevCard) prevCard.classList.remove('selected');
    }
    
    // Select the new card
    selectedUpdate = {
        id: cardId,
        update: update,
        date: dateStr,
        href: sourceHref
    };
    
    cardElement.classList.add('selected');
    
    // Populate and show the tweet panel
    el.selectedCount.textContent = "1";
    el.tweetSourceLink.textContent = sourceHref;
    el.tweetSourceLink.title = sourceHref;
    
    // Generate standard Tweet content
    const composed = composeTweetText(update, dateStr, sourceHref);
    el.tweetTextarea.value = composed;
    updateCharCount();
    
    // Slide up the tweet panel
    el.tweetPanel.classList.add('active');
}

function deselectUpdate() {
    if (selectedUpdate) {
        const cardElement = document.getElementById(selectedUpdate.id);
        if (cardElement) {
            cardElement.classList.remove('selected');
        }
    }
    selectedUpdate = null;
    el.tweetPanel.classList.remove('active');
}

// Tweet Text Composition with Smart Length Truncation
function composeTweetText(update, dateStr, sourceHref) {
    const emojiMap = {
        'feature': '🚀',
        'announcement': '📢',
        'issue': '⚠️',
        'deprecated': '🛑',
        'general': '📦'
    };
    
    const typeLower = (update.type || 'general').toLowerCase();
    const emoji = emojiMap[typeLower] || '📢';
    const typeLabel = update.type || 'Update';
    
    // Twitter counts links as 23 characters under t.co redirection wrapper
    const linkLength = 23;
    
    const prefix = `${emoji} BigQuery ${typeLabel} (${dateStr}): `;
    const suffix = `\n\nRead more: ${sourceHref}`;
    
    // Max character budget: 280
    // Budget left for update body = 280 - prefix.length - newline/spaces.length - linkLength
    // Suffix has two newlines ("\n\n") plus "Read more: " (11 chars) plus link (which is counted as 23 chars)
    // Suffix length budget = 2 (newlines) + 11 (Read more: ) + 23 (link) = 36 characters.
    const budgetForText = 280 - prefix.length - 36;
    
    let plainText = update.text;
    
    if (plainText.length > budgetForText) {
        // Truncate text and add ellipses
        plainText = plainText.substring(0, budgetForText - 3) + '...';
    }
    
    return `${prefix}${plainText}${suffix}`;
}

// Character counter styling and updates
function updateCharCount() {
    const text = el.tweetTextarea.value;
    
    // We must count URLs as 23 characters for Twitter limit validation
    // Regex to match URLs:
    const urlPattern = /https?:\/\/[^\s]+/g;
    let urlMatches = text.match(urlPattern) || [];
    
    let baseLength = text.replace(urlPattern, '').length;
    let computedLength = baseLength + (urlMatches.length * 23);
    
    el.charCount.textContent = computedLength;
    
    if (computedLength > 280) {
        el.charCount.parentNode.classList.add('warning');
        el.tweetBtn.disabled = true;
    } else {
        el.charCount.parentNode.classList.remove('warning');
        el.tweetBtn.disabled = computedLength === 0;
    }
}

// Trigger Quick Tweet (bypasses selection panel and directly opens intent)
function triggerQuickTweet(update, dateStr, sourceHref) {
    const text = composeTweetText(update, dateStr, sourceHref);
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
}

// Launch Twitter Web Intent
function publishTweet() {
    if (!el.tweetTextarea.value.trim()) return;
    
    const text = el.tweetTextarea.value;
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
}
