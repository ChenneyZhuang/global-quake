<template>
  <div class="app" :class="{ 'eew-visible': !!eew, 'detail-open': Boolean(visibleSelectedEvent || liveFocusEvent) }">
    <header class="stats-bar" :inert="isMobile && mobileSidebarOpen">
      <button
        ref="mobileMenuBtn"
        class="hamburger icon-btn"
        type="button"
        :aria-label="countM5 > 0 ? `Open earthquake list, ${countM5} M5+` : 'Open earthquake list'"
        :aria-expanded="mobileSidebarOpen"
        aria-controls="sidebar-drawer"
        @click="openMobileDrawer"
      >
        <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <span v-if="countM5 > 0" class="hamburger-badge" aria-hidden="true">{{ countM5 }}</span>
      </button>
      <h1 class="stats-title">
        <span class="brand-mark" aria-hidden="true"></span>
        <span>Global Quake</span>
      </h1>
      <div class="stats-info">
        <span class="stat-badge stat-count">
          <span class="stat-label">Events</span>{{ hasActiveFilters ? `${filteredEvents.length}/${events.length}` : events.length }}
        </span>
        <span v-if="countM5 > 0" class="stat-badge stat-m5"><span class="stat-label">M5+</span>{{ countM5 }}</span>
        <span v-if="countM7 > 0" class="stat-badge stat-m7"><span class="stat-label">M7+</span>{{ countM7 }}</span>
        <span
          class="stat-badge stat-live"
          role="status"
          :class="{ live: feedStatus === 'Live', partial: feedStatus === 'Partial' || feedStatus === 'Degraded', offline: feedStatus === 'Offline' }"
        >
          <span class="live-dot" aria-hidden="true"></span>{{ feedStatus }}
        </span>
        <span class="stat-badge stat-window"><span class="stat-label">Window</span>{{ selectedFeedLabel }}</span>
        <span v-if="selectedSources.includes('jma')" class="stat-badge stat-jma" :class="{ live: p2pConnected }">
          <span class="stat-label">Japan</span>{{ p2pConnected ? 'JMA live' : 'JMA connecting' }}
        </span>
        <span class="stat-badge stat-source"><span class="stat-label">Sources</span>{{ activeSourceText }}</span>
        <span class="stat-badge stat-time" :title="lastUpdateTooltip"><span class="stat-label">Last full</span>{{ lastUpdate }}</span>
      </div>
      <a class="back-link" href="https://ichenney.com/projects/global-quake/" aria-label="Back to Chenney’s project page">← Chenney</a>
    </header>

    <button
      class="reset-btn icon-btn"
      type="button"
      :inert="isMobile && mobileSidebarOpen"
      @click="resetView"
      title="Reset map view"
      aria-label="Reset map view"
    >
      <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V20h5v-5h4v5h5V9.5" />
      </svg>
    </button>

    <div v-if="feedStatus === 'Offline'" class="offline-bar" role="status" :inert="isMobile && mobileSidebarOpen">
      <span class="offline-dot" aria-hidden="true"></span>
      <span>
        Data feeds unreachable — retrying automatically.
        <template v-if="lastSuccessfulAt"> Last full refresh at {{ lastUpdate }}.</template>
      </span>
    </div>

    <div
      v-if="newAlerts.length"
      class="alert-bar"
      :class="{ shifted: !sidebarCollapsed && !isMobile }"
      :inert="isMobile && mobileSidebarOpen"
    >
      <span v-for="alert in newAlerts.slice(0, 3)" :key="alert.id" class="alert-item">
        <b :style="{ color: magColor(alert.mag) }">M{{ formatMag(alert.mag) }}</b>
        <span v-if="alert.source === 'JMA'" class="alert-tag">Japan live</span>
        {{ alert.place || 'Unknown location' }} · {{ timeAgo(alert.time) }}
      </span>
    </div>

    <section
      v-if="showStrongMotionLayer"
      class="strong-motion-panel"
      :class="{ mobile: isMobile }"
      :inert="isMobile && mobileSidebarOpen"
    >
      <div class="strong-motion-head">
        <div>
          <div class="strong-motion-title">NIED Strong-motion Monitor</div>
          <div class="strong-motion-time">{{ strongMotionStatusLabel }}</div>
        </div>
        <button class="strong-motion-close icon-btn" type="button" aria-label="Hide Japan sensors" @click="toggleStrongMotionLayer">
          <svg class="ui-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div class="strong-motion-frame">
        <img v-if="strongMotionImageUrl" :src="strongMotionImageUrl" alt="NIED realtime seismic intensity monitor">
        <div v-else class="strong-motion-state">{{ strongMotionStatusLabel }}</div>
      </div>
    </section>

    <div
      id="sidebar-drawer"
      class="sidebar"
      :role="isMobile ? 'dialog' : 'complementary'"
      :aria-modal="isMobile && mobileSidebarOpen ? 'true' : undefined"
      aria-label="Earthquake list and filters"
      :aria-hidden="isMobile && !mobileSidebarOpen ? 'true' : undefined"
      :inert="isMobile && !mobileSidebarOpen"
      :class="{
        collapsed: sidebarCollapsed && !isMobile,
        'mobile-open': isMobile && mobileSidebarOpen,
        'mobile-hidden': isMobile && !mobileSidebarOpen,
      }"
    >
      <div class="sidebar-header">
        <div>
          <h2>{{ filteredEvents.length === events.length ? `${events.length} earthquakes` : `${filteredEvents.length} of ${events.length}` }}</h2>
          <p v-if="!sidebarCollapsed || isMobile">{{ selectedFeedLabel }} · {{ sourceStatusLabel }}</p>
        </div>
        <button
          ref="drawerCloseBtn"
          class="toggle-btn icon-btn"
          type="button"
          :aria-label="isMobile ? 'Close earthquake drawer' : (sidebarCollapsed ? 'Expand event list' : 'Collapse event list')"
          @click="isMobile ? closeMobileDrawer() : (sidebarCollapsed = !sidebarCollapsed)"
        >
          <svg v-if="isMobile" class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
          <svg v-else-if="sidebarCollapsed" class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
          <svg v-else class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
      </div>

      <div v-if="!sidebarCollapsed || isMobile" class="sidebar-toolbar">
        <div class="search-box">
          <label class="sr-only" for="region-search">Search region, place, or source</label>
          <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            id="region-search"
            v-model="searchQuery"
            class="search-input"
            type="search"
            placeholder="Search region, place, source…"
            autocomplete="off"
          >
          <button
            v-if="searchQuery"
            type="button"
            class="search-clear icon-btn"
            aria-label="Clear region search"
            @click="searchQuery = ''"
          >
            <svg class="ui-icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div class="toolbar-actions">
          <button
            type="button"
            class="toolbar-btn"
            :class="{ active: filtersOpen || activeFilterCount > 0 }"
            :aria-expanded="filtersOpen"
            @click="filtersOpen = !filtersOpen"
          >
            <span class="filters-toggle-arrow" aria-hidden="true">{{ filtersOpen ? '▾' : '▸' }}</span>
            <span>Filters</span>
            <span v-if="activeFilterCount > 0" class="filter-count-pill">{{ activeFilterCount }}</span>
          </button>

          <button
            type="button"
            class="toolbar-btn"
            :class="{ active: replayEnabled }"
            :aria-pressed="replayEnabled"
            @click="toggleReplay"
          >
            <svg class="ui-icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            <span>Replay</span>
          </button>

          <div class="sort-group" role="group" aria-label="Sort earthquakes">
            <button
              type="button"
              class="sort-btn"
              :class="{ active: sortBy === 'time' }"
              :aria-pressed="sortBy === 'time'"
              @click="sortBy = 'time'"
            >
              Newest
            </button>
            <button
              type="button"
              class="sort-btn"
              :class="{ active: sortBy === 'mag' }"
              :aria-pressed="sortBy === 'mag'"
              @click="sortBy = 'mag'"
            >
              Strongest
            </button>
          </div>
        </div>
      </div>

      <div v-show="filtersOpen && (!sidebarCollapsed || isMobile)" class="sidebar-filters">
        <div class="filter-field">
          <label class="select-label" for="feed-filter">Catalog window</label>
          <select id="feed-filter" v-model="currentFeed" class="filter-select" @change="switchFeed(currentFeed)">
            <option v-for="f in catalogWindows" :key="f.key" :value="f.key">{{ f.label }}</option>
          </select>
        </div>
        <div class="filter-field">
          <label class="select-label" for="mag-filter">Magnitude</label>
          <select id="mag-filter" v-model.number="magFilter" class="filter-select" @change="renderMarkers">
            <option :value="0">All magnitudes</option>
            <option :value="2.5">M2.5+</option>
            <option :value="4">M4.0+</option>
            <option :value="5">M5.0+</option>
            <option :value="6">M6.0+</option>
          </select>
        </div>
        <div class="filter-field">
          <label class="select-label" for="depth-filter">Depth band</label>
          <select id="depth-filter" v-model="depthFilter" class="filter-select" @change="renderMarkers">
            <option value="all">All depths</option>
            <option value="shallow">Shallow (≤70 km)</option>
            <option value="intermediate">Intermediate (70–300 km)</option>
            <option value="deep">Deep (&gt;300 km)</option>
          </select>
        </div>
        <div class="filter-field">
          <label class="select-label" for="source-match-filter">Agency view</label>
          <select id="source-match-filter" v-model="sourceMatchFilter" class="filter-select" @change="renderMarkers">
            <option value="all">All agencies</option>
            <option value="multi">Multi-source (2+)</option>
            <option value="usgs">USGS only</option>
            <option value="emsc">EMSC only</option>
            <option value="gfz">GFZ only</option>
            <option value="geonet">GeoNet only</option>
            <option value="jma">JMA only</option>
          </select>
        </div>

        <div class="filter-field source-field">
          <div class="select-label-row">
            <span class="select-label">Data feeds</span>
            <button v-if="hasActiveFilters" type="button" class="mini-link" @click="resetAllFilters">Reset filters</button>
          </div>
          <div class="source-toggles">
            <button
              v-for="source in sourceOptions"
              :key="source.key"
              type="button"
              class="source-toggle"
              :class="{
                active: selectedSources.includes(source.key),
                'source-error': sourceHealth[source.key] === 'error',
                'source-empty': sourceHealth[source.key] === 'empty',
                'source-stale': sourceHealth[source.key] === 'stale',
              }"
              :aria-pressed="selectedSources.includes(source.key)"
              :title="sourceHealthText(source.key)"
              @click="toggleSource(source.key)"
            >
              <span>{{ source.label }}</span>
              <small v-if="selectedSources.includes(source.key)">{{ sourceState(source.key) }}</small>
            </button>
          </div>
        </div>

        <div class="filter-field layer-field">
          <div class="select-label">Map layers &amp; alerts</div>
          <div class="option-grid">
            <button
              type="button"
              class="layer-toggle"
              :class="{ active: showDepthRings }"
              :aria-pressed="showDepthRings"
              @click="toggleDepthRings"
            >
              <span class="toggle-dot" aria-hidden="true"></span>
              <span>Depth rings</span>
            </button>
            <button
              type="button"
              class="layer-toggle"
              :class="{ active: showTectonicPlates }"
              :aria-pressed="showTectonicPlates"
              @click="toggleTectonicPlates"
            >
              <span class="toggle-dot" aria-hidden="true"></span>
              <span>Plates</span>
            </button>
            <button
              type="button"
              class="layer-toggle"
              :class="{ active: showStrongMotionLayer }"
              :aria-pressed="showStrongMotionLayer"
              @click="toggleStrongMotionLayer"
            >
              <span class="toggle-dot" aria-hidden="true"></span>
              <span>JP sensors</span>
            </button>
            <button
              type="button"
              class="layer-toggle"
              :class="{ active: audioAlertsEnabled }"
              :aria-pressed="audioAlertsEnabled"
              @click="toggleAudioAlerts"
            >
              <span class="toggle-dot" aria-hidden="true"></span>
              <span>M5+ sound</span>
            </button>
            <button
              type="button"
              class="layer-toggle"
              :class="{ active: liveFocusEnabled }"
              :aria-pressed="liveFocusEnabled"
              @click="liveFocusEnabled = !liveFocusEnabled"
            >
              <span class="toggle-dot" aria-hidden="true"></span>
              <span>Live focus</span>
            </button>
            <button
              type="button"
              class="layer-toggle"
              :class="{ active: locateEnabled }"
              :aria-pressed="locateEnabled"
              @click="toggleLocate"
            >
              <span class="toggle-dot" aria-hidden="true"></span>
              <span>Wave ETA</span>
            </button>
            <button
              type="button"
              class="layer-toggle"
              :class="{ active: desktopNotificationsEnabled }"
              :aria-pressed="desktopNotificationsEnabled"
              @click="toggleDesktopNotifications"
            >
              <span class="toggle-dot" aria-hidden="true"></span>
              <span>Notify</span>
            </button>
            <button
              type="button"
              class="layer-toggle"
              :class="{ active: timeMode === 'utc' }"
              :aria-pressed="timeMode === 'utc'"
              @click="toggleTimeMode"
            >
              <span class="toggle-dot" aria-hidden="true"></span>
              <span>UTC time</span>
            </button>
          </div>
        </div>

        <div class="filter-field quick-field">
          <div class="select-label">Quick focus &amp; export</div>
          <div class="quick-actions four-up">
            <button type="button" class="quick-action" :disabled="!latestEvent" @click="latestEvent && focusEvent(latestEvent)">
              Latest
            </button>
            <button type="button" class="quick-action" :disabled="!strongestEvent" @click="strongestEvent && focusEvent(strongestEvent)">
              Strongest
            </button>
            <button type="button" class="quick-action" :disabled="!filteredEvents.length" @click="exportEvents('csv')">
              CSV
            </button>
            <button type="button" class="quick-action" :disabled="!filteredEvents.length" @click="exportEvents('geojson')">
              GeoJSON
            </button>
          </div>
        </div>
      </div>

      <div v-if="!sidebarCollapsed || isMobile" ref="sidebarListRef" class="sidebar-list">
        <div v-if="hiddenEventCount > 0 || hasActiveFilters" class="list-limit-note">
          <span>Showing {{ displayedEvents.length }} of {{ filteredEvents.length }} matching events<template v-if="filteredEvents.length !== events.length"> ({{ events.length }} total)</template>.</span>
          <button v-if="hasActiveFilters" type="button" class="mini-link" @click="resetAllFilters">Clear</button>
        </div>
        <button
          v-for="eq in displayedEvents"
          :key="eq.id"
          :data-eq-id="eq.id"
          type="button"
          class="event-card"
          :class="{
            significant: eq.mag >= 5,
            major: eq.mag >= 7,
            selected: isSelectedEvent(eq),
          }"
          :aria-current="isSelectedEvent(eq) ? 'true' : undefined"
          @click="focusEvent(eq)"
        >
          <span class="mag-badge" :style="{ background: magColor(eq.mag), color: magTextColor(eq.mag) }">{{ formatMag(eq.mag) }}</span>
          <span class="event-info">
            <span class="event-place-row">
              <span class="event-place-text">{{ eq.place || 'Unknown location' }}</span>
              <span v-if="eq.tsunami" class="event-flag danger">Tsunami</span>
            </span>
            <span class="event-meta">
              <span class="event-source" :class="{ multi: sourceCount(eq.source) > 1 }">
                {{ eq.source }}
                <span
                  v-if="sourceCount(eq.source) > 1"
                  class="confirm-badge"
                  title="Confirmed by multiple independent catalogs"
                >
                  ✓{{ sourceCount(eq.source) }}
                </span>
              </span>
              <span class="meta-depth">
                <span class="depth-dot" :style="{ background: depthColor(eq.depth) }" aria-hidden="true"></span>
                {{ formatDepth(eq.depth) }}
              </span>
              <span v-if="eq.intensityLabel" class="event-mmi" :style="{ color: mmiColor(eq.mmi) }">{{ eq.intensityLabel }}</span>
              <span v-else-if="eq.mmi != null && eq.mmi >= 1" class="event-mmi" :style="{ color: mmiColor(eq.mmi) }">MMI {{ romanMmi(eq.mmi) }}</span>
              <span>{{ timeAgo(eq.time) }}</span>
            </span>
          </span>
        </button>
        <button
          v-if="hiddenEventCount > 0"
          type="button"
          class="load-more"
          @click="loadMoreEvents"
        >
          Load {{ Math.min(LIST_PAGE_SIZE, hiddenEventCount) }} more
          <span class="load-more-remaining">({{ hiddenEventCount }} remaining)</span>
        </button>
        <button
          v-else-if="displayedEvents.length > LIST_PAGE_SIZE"
          type="button"
          class="load-more subtle"
          @click="collapseEventList"
        >
          Collapse list
        </button>
        <div v-if="filteredEvents.length === 0" class="empty-state">
          <p class="empty-title">No earthquakes shown</p>
          <p class="empty-desc">{{ emptyMessage }}</p>
          <button v-if="hasActiveFilters && events.length" type="button" class="empty-reset-btn" @click="resetAllFilters">
            Reset filters ({{ events.length }} available)
          </button>
          <button v-else-if="!selectedSources.length" type="button" class="empty-reset-btn" @click="enableAllSources">
            Enable all feeds
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="isMobile && mobileSidebarOpen"
      class="sidebar-backdrop"
      aria-hidden="true"
      @click="closeMobileDrawer"
    ></div>

    <main ref="mapContainer" class="map-container" :inert="isMobile && mobileSidebarOpen"></main>

    <section
      v-if="replayEnabled"
      class="replay-hud"
      aria-label="Historical replay controls"
      :class="{ shifted: !sidebarCollapsed && !isMobile, 'below-alert': newAlerts.length > 0 }"
      :inert="isMobile && mobileSidebarOpen"
    >
      <div class="replay-hud-top">
        <div class="replay-hud-controls">
          <button
            type="button"
            class="replay-ctrl-btn primary"
            :disabled="!baseFilteredEvents.length"
            :aria-label="replayPlaying ? 'Pause replay' : 'Play replay'"
            @click="toggleReplayPlayback"
          >
            <svg v-if="replayPlaying" class="ui-icon-xs" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
            <svg v-else class="ui-icon-xs" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 5v14l12-7z" />
            </svg>
            <span>{{ replayPlaying ? 'Pause' : 'Play' }}</span>
          </button>
          <button
            type="button"
            class="replay-ctrl-btn"
            :disabled="!baseFilteredEvents.length"
            aria-label="Step to previous earthquake"
            title="Previous earthquake"
            @click="stepReplay(-1)"
          >
            <svg class="ui-icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M6 6v12M18 6l-8 6 8 6z" />
            </svg>
          </button>
          <button
            type="button"
            class="replay-ctrl-btn"
            :disabled="!baseFilteredEvents.length"
            aria-label="Step to next earthquake"
            title="Next earthquake"
            @click="stepReplay(1)"
          >
            <svg class="ui-icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M18 6v12M6 6l8 6-8 6z" />
            </svg>
          </button>
          <button
            type="button"
            class="replay-ctrl-btn speed"
            :aria-label="`Replay speed ${replaySpeed}×. Click to change`"
            @click="cycleReplaySpeed"
          >
            {{ replaySpeed }}×
          </button>
        </div>

        <div class="replay-hud-actions">
          <span class="replay-count">{{ filteredEvents.length }} / {{ baseFilteredEvents.length }}</span>
          <button type="button" class="mini-link" :disabled="!baseFilteredEvents.length" @click="resetReplay">Reset</button>
          <button type="button" class="replay-close icon-btn" aria-label="Exit replay mode" @click="toggleReplay">
            <svg class="ui-icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <div class="replay-slider-row">
        <label class="sr-only" for="replay-timeline-slider">Replay timeline position</label>
        <input
          id="replay-timeline-slider"
          class="replay-slider"
          type="range"
          min="0"
          max="100"
          step="0.5"
          :value="replayProgress"
          :aria-valuetext="`${replayTimeLabel}, ${filteredEvents.length} of ${baseFilteredEvents.length} events`"
          :style="{ '--slider-progress': `${replayProgress}%` }"
          :disabled="!baseFilteredEvents.length"
          @input="setReplayProgress($event.target.value)"
        >
      </div>

      <div class="replay-hud-times">
        <span>{{ replayBounds.start ? formatEventTime(replayBounds.start) : '—' }}</span>
        <strong class="replay-current-time">{{ replayTimeLabel }}</strong>
        <span>{{ replayBounds.end ? formatEventTime(replayBounds.end) : '—' }}</span>
      </div>
    </section>

    <section
      v-if="visibleSelectedEvent && !liveFocusEvent"
      class="detail-panel"
      aria-label="Selected earthquake details"
      :class="{ shifted: !sidebarCollapsed && !isMobile }"
      :inert="isMobile && mobileSidebarOpen"
    >
      <button class="detail-close icon-btn" type="button" aria-label="Close event details" @click="selectedEvent = null">
        <svg class="ui-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>

      <div class="detail-header-row">
        <span class="detail-mag-pill" :style="{ background: magColor(visibleSelectedEvent.mag), color: magTextColor(visibleSelectedEvent.mag) }">
          M{{ formatMag(visibleSelectedEvent.mag) }}
        </span>
        <span class="detail-depth-pill">
          <span class="depth-dot" :style="{ background: depthColor(visibleSelectedEvent.depth) }" aria-hidden="true"></span>
          {{ depthLabel(visibleSelectedEvent.depth) }} · {{ formatDepth(visibleSelectedEvent.depth, 1) }}
        </span>
        <span v-if="visibleSelectedEvent.tsunami" class="detail-alert-pill danger">
          Tsunami {{ typeof visibleSelectedEvent.tsunami === 'string' ? visibleSelectedEvent.tsunami : 'Flag' }}
        </span>
        <span v-else-if="visibleSelectedEvent.alert" class="detail-alert-pill" :class="`pager-${visibleSelectedEvent.alert}`">
          PAGER {{ visibleSelectedEvent.alert }}
        </span>
        <span v-else-if="visibleSelectedEvent.mag >= 6" class="detail-alert-pill warn">
          Strong M6+
        </span>
      </div>

      <h2 class="detail-place">{{ visibleSelectedEvent.place || 'Unknown location' }}</h2>

      <div class="detail-grid">
        <div class="detail-item">
          <span class="detail-label">Origin time</span>
          <span class="detail-value">
            {{ formatEventTime(visibleSelectedEvent.time) }} ·
            <span class="nowrap">{{ timeAgo(visibleSelectedEvent.time) }}</span>
          </span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Coordinates</span>
          <span class="detail-value detail-coords-val">
            <span>{{ formatCoords(visibleSelectedEvent.lat, visibleSelectedEvent.lng) }}</span>
            <button type="button" class="copy-coords-btn" @click="copyEventCoords(visibleSelectedEvent)">
              {{ copiedCoordsId === visibleSelectedEvent.id ? 'Copied' : 'Copy' }}
            </button>
          </span>
        </div>
        <div v-if="selectedDistanceKm != null" class="detail-item">
          <span class="detail-label">Distance</span>
          <span class="detail-value">{{ selectedDistanceKm.toFixed(0) }} km from you</span>
        </div>
        <div v-if="visibleSelectedEvent.mmi != null && visibleSelectedEvent.mmi >= 1" class="detail-item">
          <span class="detail-label">Max intensity</span>
          <span class="detail-value" :style="{ color: mmiColor(visibleSelectedEvent.mmi) }">MMI {{ romanMmi(visibleSelectedEvent.mmi) }}</span>
        </div>
        <div v-if="visibleSelectedEvent.intensityLabel" class="detail-item">
          <span class="detail-label">JMA intensity</span>
          <span class="detail-value" :style="{ color: mmiColor(visibleSelectedEvent.mmi) }">
            {{ visibleSelectedEvent.intensityLabel }}
          </span>
        </div>
        <div v-if="visibleSelectedEvent.felt != null" class="detail-item">
          <span class="detail-label">Felt reports</span>
          <span class="detail-value">{{ visibleSelectedEvent.felt }}</span>
        </div>
        <div v-if="visibleSelectedEvent.cdi && visibleSelectedEvent.cdi >= 1" class="detail-item">
          <span class="detail-label">Community intensity</span>
          <span class="detail-value" :style="{ color: mmiColor(Math.min(visibleSelectedEvent.cdi, 10)) }">
            MMI {{ romanMmi(Math.min(visibleSelectedEvent.cdi, 10)) }}
          </span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Catalogs</span>
          <span class="detail-value">
            {{ visibleSelectedEvent.source }}
            <span v-if="sourceCount(visibleSelectedEvent.source) > 1" class="confirm-badge inline">
              ✓{{ sourceCount(visibleSelectedEvent.source) }} confirmed
            </span>
          </span>
        </div>
      </div>

      <div class="detail-action-row">
        <button type="button" class="detail-action" @click="focusEvent(visibleSelectedEvent)">
          Center map
        </button>
        <button v-if="visibleSelectedEvent.detail" type="button" class="detail-action" @click="loadShakeMap(visibleSelectedEvent)">
          MMI ShakeMap
        </button>
        <a
          v-for="link in selectedSourceLinks"
          :key="link.url"
          class="detail-action"
          :href="link.url"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ link.source }} ↗
        </a>
      </div>
    </section>

    <section
      v-if="shakeMap.open"
      class="shakemap-panel"
      :class="{ shifted: !sidebarCollapsed && !isMobile }"
      :inert="isMobile && mobileSidebarOpen"
    >
      <button class="detail-close icon-btn" type="button" aria-label="Close ShakeMap" @click="closeShakeMap">
        <svg class="ui-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
      <div class="shakemap-title">MMI ShakeMap</div>
      <div class="shakemap-subtitle">{{ shakeMap.place || 'Selected event' }}</div>
      <div v-if="shakeMap.loading" class="shakemap-state">Loading ShakeMap...</div>
      <div v-else-if="shakeMap.error" class="shakemap-state">{{ shakeMap.error }}</div>
      <a v-else-if="shakeMap.imageUrl" :href="shakeMap.productUrl || shakeMap.imageUrl" target="_blank" rel="noopener noreferrer">
        <img class="shakemap-image" :src="shakeMap.imageUrl" alt="USGS ShakeMap intensity image">
      </a>
      <div v-if="shakeMap.productUrl" class="shakemap-links">
        <a :href="shakeMap.productUrl" target="_blank" rel="noopener noreferrer">Open USGS product</a>
      </div>
    </section>

    <section
      v-if="liveFocusEvent"
      class="broadcast-panel"
      :class="{ shifted: !sidebarCollapsed && !isMobile }"
      :inert="isMobile && mobileSidebarOpen"
    >
      <div class="broadcast-kicker">
        <span class="broadcast-live-dot" aria-hidden="true"></span>
        Major earthquake detected
      </div>
      <div class="broadcast-main">
        <div class="broadcast-mag-stack">
          <span class="broadcast-mag-label">Magnitude</span>
          <span class="broadcast-mag" :style="{ color: magColor(liveFocusEvent.mag) }">
            {{ formatMag(liveFocusEvent.mag) }}
          </span>
        </div>
        <div class="broadcast-intensity">
          <span class="broadcast-mag-label">Impact</span>
          <span class="broadcast-intensity-value" :style="{ background: intensityColor(estimatedIntensity(liveFocusEvent)) }">
            {{ estimatedIntensityLabel(liveFocusEvent) }}
          </span>
        </div>
        <div class="broadcast-info">
          <div class="broadcast-place">{{ liveFocusEvent.place || 'Unknown location' }}</div>
          <div class="broadcast-message">{{ liveFocusMessage(liveFocusEvent) }}</div>
          <div class="broadcast-meta">
            <span>{{ formatEventTime(liveFocusEvent.time) }}</span>
            <span>{{ formatDepth(liveFocusEvent.depth, 1) }} deep</span>
            <span>{{ liveFocusEvent.source || 'Unknown source' }}</span>
          </div>
        </div>
      </div>
      <button class="broadcast-close icon-btn" type="button" aria-label="Close live focus" @click="clearLiveFocus">
        <svg class="ui-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </section>

    <section
      v-if="eew"
      class="eew-panel"
      :class="{ cancelled: eew.cancelled, shifted: !sidebarCollapsed && !isMobile }"
      aria-live="polite"
      :inert="isMobile && mobileSidebarOpen"
    >
      <div class="eew-head">
        <span class="eew-pulse" aria-hidden="true"></span>
        <span class="eew-title">Japan Earthquake Early Warning</span>
        <span v-if="eew.cancelled" class="eew-cancelled">Cancelled</span>
        <button class="icon-btn eew-close" type="button" aria-label="Dismiss early warning" @click="eew = null">
          <svg class="ui-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div class="eew-main">
        <div class="eew-intensity">
          <span class="eew-intensity-label">Max shaking</span>
          <span class="eew-intensity-value" :style="{ background: mmiColor(eew.maxMmi) }">
            {{ eew.maxMmi > 0 ? (eew.areas[0]?.intensityLabel || `MMI ${romanMmi(eew.maxMmi)}`) : '—' }}
          </span>
        </div>
        <div class="eew-meta">
          <span v-if="eew.place">{{ eew.place }}</span>
          <span>{{ formatDepth(eew.depth) }} deep</span>
          <span>{{ eew.areas.length }} area{{ eew.areas.length === 1 ? '' : 's' }} reported</span>
        </div>
      </div>

      <ul v-if="eew.areas.length" class="eew-areas">
        <li v-for="area in eew.areas.slice(0, 6)" :key="area.name" class="eew-area">
          <span class="eew-area-name">{{ area.name }}</span>
          <span class="eew-area-scale" :style="{ color: mmiColor(area.mmi) }">
            {{ area.intensityLabel }}
          </span>
        </li>
      </ul>

      <p class="eew-notice">
        Live information relayed by P2PQuake, not a certified earthquake early-warning service.
      </p>
    </section>

    <section
      v-if="waveStatus"
      class="wave-panel"
      :class="{ unavailable: waveStatus.status === 'unavailable', shifted: !sidebarCollapsed && !isMobile }"
      aria-live="polite"
      :inert="isMobile && mobileSidebarOpen"
    >
      <template v-if="waveStatus.status === 'unavailable'">
        <div class="wave-head">
          <span class="wave-title">Wave times unavailable</span>
        </div>
        <div class="wave-note">{{ waveStatus.note }}</div>
      </template>
      <template v-else>
        <div class="wave-head">
          <span class="wave-title">Wave times for you</span>
          <span class="wave-distance">{{ waveStatus.distanceKm.toFixed(0) }} km away</span>
        </div>
        <div class="wave-note">{{ waveStatus.note }}</div>
        <div class="wave-bars">
          <div class="wave-bar">
            <span class="wave-bar-label">P wave</span>
            <span class="wave-track">
              <span
                class="wave-fill wave-p"
                :style="{ width: Math.min(100, (waveStatus.elapsedSec / waveStatus.pSec) * 100) + '%' }"
              ></span>
            </span>
          </div>
          <div class="wave-bar">
            <span class="wave-bar-label">S wave</span>
            <span class="wave-track">
              <span
                class="wave-fill wave-s"
                :style="{ width: Math.min(100, (waveStatus.elapsedSec / waveStatus.sSec) * 100) + '%' }"
              ></span>
            </span>
          </div>
        </div>
        <p class="eew-notice">
          Estimated with uniform wave speeds. Accuracy depends on your location permission and
          the quake's age — this is not an early-warning service.
        </p>
      </template>
    </section>

    <section
      class="legend-panel"
      :class="{ open: legendOpen, mobile: isMobile }"
      :inert="isMobile && mobileSidebarOpen"
      aria-label="Map legend"
    >
      <button
        v-if="isMobile"
        class="legend-toggle icon-btn"
        type="button"
        :aria-label="legendOpen ? 'Close map legend' : 'Key: open map legend'"
        :aria-expanded="legendOpen"
        @click="legendOpen = !legendOpen"
      >
        <svg v-if="legendOpen" class="ui-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
        <template v-else>
          <svg class="ui-icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="7" cy="7" r="2.5" />
            <circle cx="7" cy="17" r="2.5" />
            <path d="M12 7h8M12 17h8" />
          </svg>
          <span class="legend-btn-text">Key</span>
        </template>
      </button>
      <template v-if="!isMobile || legendOpen">
        <div class="legend-section">
          <div class="legend-title">Magnitude</div>
          <div class="legend-grid">
            <div v-for="item in magLegend" :key="item.label" class="legend-row">
              <span class="legend-dot" :style="{ background: item.color }"></span>
              <span class="legend-label">{{ item.label }}</span>
            </div>
          </div>
        </div>
        <div v-if="showDepthRings" class="legend-section">
          <div class="legend-title">Depth ring</div>
          <div class="legend-grid">
            <div v-for="item in depthLegend" :key="item.label" class="legend-row">
              <span class="legend-dot depth-ring" :style="{ borderColor: item.color }"></span>
              <span class="legend-label">{{ item.label }}</span>
            </div>
          </div>
        </div>
      </template>
    </section>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  fetchEMSC,
  fetchGFZ,
  fetchGeoNet,
  fetchUSGS,
  fetchWithTimeout,
  withRetry,
  depthColor,
  formatMag,
  jmaScaleToIntensity,
  normalizeEvent,
  normalizeJmaReport,
  P2P_QUAKE_MSG,
  P2PQUAKE_WS,
  timeAgo,
} from './utils/api.js'
// Pure display/geometry helpers live in their own module so they can be unit
// tested without mounting the component (see tests/geo.test.mjs).
import {
  computeWaveStatus,
  inCatalogWindow,
  dedupeEvents,
  depthLabel,
  estimatedIntensity,
  filterEvents,
  formatCoords,
  greatCircleKm,
  intensityColor,
  isSameEarthquake,
  magColor,
  magTextColor,
  mmiColor,
  reconcileSelectedEvent,
  romanMmi,
  safeText,
  sortEvents,
  stepReplayTargetProgress,
} from './utils/geo.js'

const catalogWindows = [
  { key: 'all_hour', label: 'Past hour', hours: 1 },
  { key: 'all_day', label: 'Past 24 hours', hours: 24 },
  { key: 'all_week', label: 'Past 7 days', hours: 24 * 7 },
  // Same 7-day window but filtered to M4.5+ at the source: 57 KB instead of
  // 1.5 MB. Already fetched by key name, just never exposed in the UI.
  { key: '4.5_week', label: 'M4.5+ past 7 days', hours: 24 * 7 },
]

const sourceOptions = [
  { key: 'usgs', label: 'USGS' },
  { key: 'emsc', label: 'EMSC Europe' },
  { key: 'gfz', label: 'GFZ/GEOFON' },
  { key: 'geonet', label: 'GeoNet NZ' },
  { key: 'jma', label: 'JMA' },
]

const magLegend = [
  { label: '<M2', color: '#66ccff' },
  { label: 'M2–3', color: '#44bb44' },
  { label: 'M3–4', color: '#aacc00' },
  { label: 'M4–5', color: '#ffcc00' },
  { label: 'M5–6', color: '#ff8800' },
  { label: 'M6–7', color: '#ff6600' },
  { label: 'M7–8', color: '#ff2222' },
  { label: 'M8+', color: '#cc00cc' },
]

const depthLegend = [
  { label: '0–10 km', color: '#8ef6ff' },
  { label: '10–30 km', color: '#37d4d8' },
  { label: '30–70 km', color: '#2ea8ff' },
  { label: '70–150 km', color: '#3476d8' },
  { label: '150–300 km', color: '#5156b8' },
  { label: '300+ km', color: '#6b4aa5' },
]

const REPLAY_SPEEDS = [1, 2, 4, 8]

const mapContainer = ref(null)
const mobileMenuBtn = ref(null)
const drawerCloseBtn = ref(null)
const sidebarListRef = ref(null)
const events = ref([])
const newAlerts = ref([])
const newIds = ref(new Set())
const currentFeed = ref('all_day')
const selectedSources = ref(['usgs', 'emsc', 'gfz', 'geonet', 'jma'])
const magFilter = ref(0)
const depthFilter = ref('all')
const sourceMatchFilter = ref('all')
const searchQuery = ref('')
const sortBy = ref('time')
const selectedEvent = ref(null)
const copiedCoordsId = ref(null)
const lastSuccessfulAt = ref(0)
const lastAttemptAt = ref(0)
const lastPartialAt = ref(0)
const lastUpdate = computed(() => lastSuccessfulAt.value ? new Date(lastSuccessfulAt.value).toLocaleTimeString() : '—')
const usingCachedFallback = ref(false)
const requestFailed = ref(false)
const loadingData = ref(false)
const showDepthRings = ref(false)
const showTectonicPlates = ref(true)
const showStrongMotionLayer = ref(false)
const strongMotionStatus = ref('idle')
const strongMotionTimestamp = ref('')
const strongMotionImageUrl = ref('')
const audioAlertsEnabled = ref(false)
const liveFocusEnabled = ref(true)
const desktopNotificationsEnabled = ref(false)
const timeMode = ref('local')
const replayEnabled = ref(false)
const replayPlaying = ref(false)
const replayProgress = ref(100)
const replaySpeed = ref(1)
const replayLockedBounds = ref(null)
const sidebarCollapsed = ref(true)
// The filter panel used to eat 90%+ of the sidebar height (measured: 697px of
// 711px on desktop), squeezing the event list to a sliver. Collapsible by
// default, remembered across reloads.
const filtersOpen = ref(false)
const mobileSidebarOpen = ref(false)
const legendOpen = ref(false)
const isMobile = ref(false)
// Japan earthquake early-warning bulletin (P2PQuake code 556). This is live
// information, not a certified EEW service — see the notice in the panel.
const eew = ref(null)
const eewHistory = ref([])
// Per-source health so a dead source is visible instead of silently showing
// zero events while still being listed as active.
const sourceHealth = ref({ usgs: 'idle', emsc: 'idle', gfz: 'idle', geonet: 'idle', jma: 'idle' })
// Per-source timestamp of the last successful fetch, used to detect a source
// that has gone stale (no data for several poll cycles) rather than only one
// that threw an exception.
const sourceLastOk = ref({ usgs: 0, emsc: 0, gfz: 0, geonet: 0 })
// Optional geolocation, used only to turn the raw P/S wave speeds into an
// arrival countdown for the user. Off by default — nothing is requested until
// the user opts in.
const locateEnabled = ref(false)
const userLocation = ref(null)
const waveStatus = ref(null)
const p2pConnected = ref(false)
const shakeMap = ref({
  open: false,
  loading: false,
  place: '',
  imageUrl: '',
  productUrl: '',
  error: '',
})
const liveFocusEvent = ref(null)

let map = null
let markerLayer = null
let selectionLayer = null
let effectLayer = null
let epicenterEffectMarker = null
let strongMotionTimer = null
let strongMotionController = null
let strongMotionLastUrl = ''
let strongMotionPreferredDelayMs = 30_000
let pWaveCircle = null
let sWaveCircle = null
let seismicWaveTimer = null
let mapRenderer = null
let resizeObserver = null
let pollTimer = null
let p2pSocket = null
let p2pReconnectTimer = null
let lastFetchTime = 0
let loadRequestId = 0
let initialLoadDone = false
let suppressNextFreshAlerts = false
let copiedCoordsTimer = null
let catalogEventsRaw = []
let jmaLiveEvents = []
let knownIds = new Set()
// knownIds only ever grew, so a long-lived tab accumulated every event id ever
// seen. Cap it and drop the oldest entries on overflow.
const KNOWN_IDS_MAX = 20_000

function rememberId(id, set) {
  if (set === knownIds && set.size >= KNOWN_IDS_MAX) {
    // Set preserves insertion order, so the first values are the oldest.
    const excess = set.size - KNOWN_IDS_MAX + 1
    let dropped = 0
    for (const old of set) {
      set.delete(old)
      if (++dropped >= excess) break
    }
  }
  set.add(id)
}
let alertTimers = []
let audioContext = null
let lastAudioAlertAt = 0
let replayTimer = null
let liveFocusTimer = null
const feedCache = new Map()
const sourceCache = new Map()
// Raw USGS FeatureCollections keyed by feed, so a 304 Not Modified can reuse
// the previous payload instead of re-downloading up to 1.5 MB (all_week).
const rawUsgsCache = new Map()

// --- Settings persistence ---
// Previously every control reset on reload: window, magnitude filter, alert
// toggles, sidebar state, timezone — 20+ values lost on refresh.
const SETTINGS_KEY = 'global-quake:settings:v1'
const persistedRefs = {
  currentFeed,
  selectedSources,
  magFilter,
  depthFilter,
  sortBy,
  replaySpeed,
  showDepthRings,
  showTectonicPlates,
  audioAlertsEnabled,
  liveFocusEnabled,
  timeMode,
  sidebarCollapsed,
  filtersOpen,
  legendOpen,
}

function loadSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY)
    if (!raw) return
    const saved = JSON.parse(raw)
    for (const key of Object.keys(persistedRefs)) {
      if (saved[key] !== undefined) persistedRefs[key].value = saved[key]
    }
  } catch {
    // Corrupt or unavailable storage: start from defaults.
  }
}

let settingsSaveTimer = null
function saveSettings() {
  if (settingsSaveTimer) clearTimeout(settingsSaveTimer)
  settingsSaveTimer = setTimeout(() => {
    try {
      const payload = {}
      for (const key of Object.keys(persistedRefs)) payload[key] = persistedRefs[key].value
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload))
    } catch {
      // Storage quota or privacy mode: settings just won't survive reload.
    }
  }, 150)
}
for (const key of Object.keys(persistedRefs)) {
  watch(persistedRefs[key], saveSettings)
}

// Cache must outlive the poll interval, otherwise every poll misses the cache
// and re-downloads the full feed (all_week is ~1.5 MB) every single minute.
// Kept slightly above CATALOG_POLL_MS so a normal poll cycle hits the cache.
const FEED_CACHE_MS = 90_000
const CATALOG_POLL_MS = 60_000
const ALERT_EVENT_MAX_AGE_MS = 15 * 60 * 1000
const ALERT_DISPLAY_MS = 15_000
const NEW_MARKER_MS = 30_000
const STRONG_MOTION_POLL_MS = 4_000
const KMONI_IMAGE_TIMEOUT_MS = 3_500
const KMONI_BASE = 'https://www.kmoni.bosai.go.jp/data/map_img/RealTimeImg/jma_s'
// A source that stops delivering for this long is marked stale, not merely
// "not checked yet". Roughly 3x the catalog poll interval.
const STALE_SOURCE_MS = 3 * 60 * 1000
const LOCATE_TIMEOUT_MS = 8_000
const P_WAVE_KM_PER_SEC = 6.0
const S_WAVE_KM_PER_SEC = 3.5

const selectedFeed = computed(() => catalogWindows.find(feed => feed.key === currentFeed.value) || catalogWindows[1])
const selectedFeedLabel = computed(() => selectedFeed.value.label)
const sortedEvents = computed(() => sortEvents(events.value, sortBy.value))
const activeFilterCount = computed(() => {
  let count = 0
  if (magFilter.value > 0) count++
  if (depthFilter.value !== 'all') count++
  if (sourceMatchFilter.value !== 'all') count++
  if (searchQuery.value.trim()) count++
  return count
})
const hasActiveFilters = computed(() => activeFilterCount.value > 0)
const baseFilteredEvents = computed(() => filterEvents(sortedEvents.value, {
  minMag: magFilter.value,
  depthBand: depthFilter.value,
  sourceFilter: sourceMatchFilter.value,
  query: searchQuery.value,
}))

function computeReplayBounds(items) {
  if (!items.length) return { start: 0, end: 0, span: 0 }
  const times = items.map(event => event.time).filter(Number.isFinite)
  if (!times.length) return { start: 0, end: 0, span: 0 }
  const start = Math.min(...times)
  const end = Math.max(...times)
  return { start, end, span: Math.max(1, end - start) }
}

function lockReplayBounds(items) {
  const bounds = computeReplayBounds(items)
  return bounds.span > 0 ? bounds : null
}

const replayBounds = computed(() => {
  if (replayEnabled.value && replayLockedBounds.value && replayLockedBounds.value.span > 0) {
    return replayLockedBounds.value
  }
  return computeReplayBounds(baseFilteredEvents.value)
})
const replayTime = computed(() => {
  if (!replayEnabled.value) return replayBounds.value.end
  return replayBounds.value.start + replayBounds.value.span * (replayProgress.value / 100)
})
const replayTimeLabel = computed(() => {
  if (!baseFilteredEvents.value.length || replayBounds.value.span <= 0) return 'No events'
  return formatEventTime(replayTime.value)
})
const filteredEvents = computed(() => {
  if (!replayEnabled.value) return baseFilteredEvents.value
  return baseFilteredEvents.value.filter(event => event.time <= replayTime.value)
})
const displayedEvents = computed(() => filteredEvents.value.slice(0, listLimit.value))
const hiddenEventCount = computed(() => Math.max(0, filteredEvents.value.length - displayedEvents.value.length))
// How many rows the list renders. Previously hard-coded to 650, which silently
// dropped 70% of a 7-day catalog (all_week returns ~2,240 events). Now the user
// can page through the rest.
const LIST_PAGE_SIZE = 200
const listLimit = ref(LIST_PAGE_SIZE)

function loadMoreEvents() {
  listLimit.value += LIST_PAGE_SIZE
  nextTick().then(renderMarkers)
}

function collapseEventList() {
  listLimit.value = LIST_PAGE_SIZE
}
const countM5 = computed(() => events.value.filter(event => event.mag >= 5).length)
const countM7 = computed(() => events.value.filter(event => event.mag >= 7).length)
const latestEvent = computed(() => [...events.value].sort((a, b) => (b.time || 0) - (a.time || 0))[0] || null)
const strongestEvent = computed(() => events.value.reduce((best, event) => {
  if (!best) return event
  return (event.mag ?? -1) > (best.mag ?? -1) ? event : best
}, null))
const visibleSelectedEvent = computed(() => {
  const eq = selectedEvent.value
  if (!eq) return null
  if (!replayEnabled.value && !hasActiveFilters.value) return eq
  return filteredEvents.value.some(item => isSelectedEvent(item)) ? eq : null
})
watch([visibleSelectedEvent, userLocation], ([eq]) => {
  waveStatus.value = locateEnabled.value ? computeWaveStatus(eq, userLocation.value) : null
})
watch(() => visibleSelectedEvent.value?.id, () => {
  if (shakeMap.value.open) closeShakeMap()
})

const selectedDistanceKm = computed(() => {
  if (!userLocation.value || !visibleSelectedEvent.value) return null
  const km = greatCircleKm(userLocation.value.lat, userLocation.value.lng, visibleSelectedEvent.value.lat, visibleSelectedEvent.value.lng)
  return Number.isFinite(km) ? km : null
})
const selectedSourceLinks = computed(() => {
  const eq = visibleSelectedEvent.value
  if (!eq) return []
  const raw = Array.isArray(eq.sourceLinks) && eq.sourceLinks.length
    ? eq.sourceLinks
    : (eq.url ? [{ source: eq.source || 'Source', url: eq.url }] : [])
  return raw.filter(link => link?.url && /^https?:\/\//.test(link.url))
})
function sourceState(key) {
  if (key === 'jma') return p2pConnected.value ? 'Live' : 'Connecting'
  if (requestFailed.value) return 'Failed'
  return { ok: 'Live', empty: 'Empty', error: 'Failed', stale: 'Stale' }[sourceHealth.value[key]] || 'Checking'
}
const activeSources = computed(() => selectedSources.value.filter(key => ['Live', 'Empty'].includes(sourceState(key))))
const activeSourceText = computed(() => activeSources.value.map(key => key === 'geonet' ? 'GeoNet' : key.toUpperCase()).join(' + ') || '—')
const feedStatus = computed(() => {
  if (!selectedSources.value.length) return 'Paused'
  if (loadingData.value) return 'Loading'
  if (!activeSources.value.length) return selectedSources.value.every(key => key === 'jma') ? 'Waiting' : 'Offline'
  if (usingCachedFallback.value) return 'Degraded'
  return activeSources.value.length < selectedSources.value.length ? 'Partial' : 'Live'
})
const lastUpdateTooltip = computed(() => {
  const stamp = time => time ? new Date(time).toLocaleString() : '—'
  return [
    `Last full catalog refresh: ${stamp(lastSuccessfulAt.value)}`,
    `Last partial refresh: ${stamp(lastPartialAt.value)}`,
    `Last attempt: ${stamp(lastAttemptAt.value)}`,
  ].join('\n')
})
const sourceStatusLabel = computed(() => {
  const unavailable = selectedSources.value.filter(key => !activeSources.value.includes(key))
  if (unavailable.length) return unavailable.map(key => key.toUpperCase() + ': ' + sourceState(key)).join(' · ')
  return activeSourceText.value
})
const emptyMessage = computed(() => {
  if (!selectedSources.value.length) return 'Choose a feed in Filters to resume.'
  if (loadingData.value) return 'Loading earthquake data…'
  if (feedStatus.value === 'Offline' && !events.value.length) return 'Data unavailable. Retrying automatically.'
  if (events.value.length && replayEnabled.value && !baseFilteredEvents.value.length) return 'No loaded events match your current filters.'
  if (events.value.length && replayEnabled.value) return 'Timeline is before the first earthquake in this window.'
  if (events.value.length) return 'No loaded events match your active filters.'
  if (selectedSources.value.every(key => key === 'jma')) return 'Waiting for the next JMA event.'
  return 'No matching events reported by available sources.'
})
const strongMotionStatusLabel = computed(() => {
  if (!showStrongMotionLayer.value) return 'off'
  if (strongMotionStatus.value === 'live') return strongMotionTimestamp.value || 'live'
  if (strongMotionStatus.value === 'loading') return 'loading'
  if (strongMotionStatus.value === 'unavailable') return 'unavailable'
  return 'standby'
})

function estimatedIntensityLabel(eq) {
  const intensity = estimatedIntensity(eq)
  if (intensity == null) return '?'
  return eq?.mmi != null ? romanMmi(intensity) : `${intensity}`
}

function liveFocusMessage(eq) {
  if (eq?.tsunami) return 'Tsunami flag present. Follow official emergency guidance.'
  if ((eq?.mag ?? 0) >= 7) return 'Strong shaking is possible near the epicenter. Stay alert and check official updates.'
  if ((eq?.mag ?? 0) >= 6) return 'Potentially damaging earthquake. Review nearby conditions and official bulletins.'
  return 'Fresh M5+ earthquake. Monitor updates and be prepared for aftershocks.'
}

function formatDepth(depth, digits = 0) {
  if (depth == null || depth === '') return '?'
  const num = Number(depth)
  if (!Number.isFinite(num)) return '?'
  return `${num.toFixed(digits)} km`
}

function isSelectedEvent(eq) {
  if (!selectedEvent.value || !eq) return false
  return selectedEvent.value.id === eq.id || isSameEarthquake(selectedEvent.value, eq)
}

function resetAllFilters() {
  magFilter.value = 0
  depthFilter.value = 'all'
  sourceMatchFilter.value = 'all'
  searchQuery.value = ''
  listLimit.value = LIST_PAGE_SIZE
  nextTick().then(renderMarkers)
}

function enableAllSources() {
  selectedSources.value = sourceOptions.map(s => s.key)
  lastFetchTime = 0
  suppressNextFreshAlerts = true
  loadData()
}

function openMobileDrawer() {
  mobileSidebarOpen.value = true
  nextTick(() => drawerCloseBtn.value?.focus())
}

function closeMobileDrawer() {
  mobileSidebarOpen.value = false
  nextTick(() => mobileMenuBtn.value?.focus())
}

async function copyEventCoords(eq) {
  if (!eq || eq.lat == null || eq.lng == null) return
  const text = `${Number(eq.lat).toFixed(4)}, ${Number(eq.lng).toFixed(4)}`
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // Clipboard unavailable in insecure contexts; still show brief feedback or fail silently.
  }
  copiedCoordsId.value = eq.id
  if (copiedCoordsTimer) clearTimeout(copiedCoordsTimer)
  copiedCoordsTimer = setTimeout(() => { copiedCoordsId.value = null }, 1800)
}

function formatEventTime(timestamp) {
  const date = new Date(timestamp)
  if (!Number.isFinite(date.getTime())) return '-'
  if (timeMode.value === 'utc') {
    return `${date.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, '')} UTC`
  }
  return `${date.toLocaleString()} Local`
}

function formatFileStamp(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-').replace('T', '_').replace('Z', 'UTC')
}

function checkMobile() {
  const wasMobile = isMobile.value
  isMobile.value = window.innerWidth < 768
  if (wasMobile && !isMobile.value) mobileSidebarOpen.value = false
}

function initMap() {
  map = L.map(mapContainer.value, {
    center: [20, 0],
    zoom: 2,
    zoomControl: false,
    attributionControl: true,
    touchZoom: true,
    tap: true,
    bounceAtZoomLimits: false,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
  })

  // Basemap: Esri Dark Gray Canvas — anonymous, no API key, visually close
  // to CARTO Dark Matter. Switched from CARTO because their basemaps now
  // require a (free) API key and show an "API key required" watermark on
  // anonymous raster tiles; the raster endpoint is also being retired.
  // If you ever want CARTO back: request a free key at carto.com/basemaps/apikey/
  // and use https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=KEY
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ | &copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> contributors',
    maxZoom: 19,
  }).addTo(map)

  L.control.zoom({ position: 'bottomright' }).addTo(map)
  markerLayer = L.layerGroup().addTo(map)
  selectionLayer = L.layerGroup().addTo(map)
  effectLayer = L.layerGroup().addTo(map)
  mapRenderer = L.canvas({ padding: 0.5 })

  map.setMinZoom(1)
  map.options.worldCopyJump = true
  map.setMaxBounds([[-85, -540], [85, 540]])
  map.options.maxBoundsViscosity = 0.2
  map.on('click', () => { selectedEvent.value = null })
  map.on('moveend zoomend', renderMarkers)

  if (window.ResizeObserver) {
    resizeObserver = new ResizeObserver(() => map?.invalidateSize())
    resizeObserver.observe(mapContainer.value)
  }
}

function renderSelectedRing() {
  if (!selectionLayer || !map) return
  selectionLayer.clearLayers()
  const eq = visibleSelectedEvent.value
  if (!eq || eq.lat == null || eq.lng == null) return
  const zoomScale = markerZoomScale(map.getZoom())
  const baseRadius = markerRadius(eq.mag, zoomScale)
  const worldOffsets = visibleWorldOffsets()

  for (const offset of worldOffsets) {
    const wrappedLng = eq.lng + offset
    if (!isLngNearView(wrappedLng)) continue

    L.circleMarker([eq.lat, wrappedLng], {
      radius: baseRadius + 9,
      color: '#ffeb66',
      weight: 2.5,
      opacity: 0.95,
      fillColor: '#ffeb66',
      fillOpacity: 0.12,
      dashArray: '5 4',
      interactive: false,
      renderer: mapRenderer,
    }).addTo(selectionLayer)

    L.circleMarker([eq.lat, wrappedLng], {
      radius: baseRadius + 3.5,
      color: '#ffffff',
      weight: 2.2,
      opacity: 0.95,
      fill: false,
      interactive: false,
      renderer: mapRenderer,
    }).addTo(selectionLayer)
  }
}

function renderMarkers() {
  if (!markerLayer || !map) return
  markerLayer.clearLayers()
  const zoom = map.getZoom()
  const zoomScale = markerZoomScale(zoom)
  const worldOffsets = visibleWorldOffsets()

  // Render smaller events first and selected / strong events on top so large
  // quakes and the active selection are never hidden under dense M1 clusters.
  const ordered = [...filteredEvents.value].sort((a, b) => {
    const aSel = isSelectedEvent(a) ? 1 : 0
    const bSel = isSelectedEvent(b) ? 1 : 0
    if (aSel !== bSel) return aSel - bSel
    return (a.mag ?? 0) - (b.mag ?? 0)
  })

  for (const eq of ordered) {
    if (eq.lat == null || eq.lng == null) continue
    const selected = isSelectedEvent(eq)
    const radius = markerRadius(eq.mag, zoomScale) + (selected ? 2 : 0)
    const ringWeight = selected ? 2.8 : (newIds.value.has(eq.id) ? 3.5 : markerStrokeWeight(eq))
    const strokeColor = selected
      ? '#ffffff'
      : newIds.value.has(eq.id)
        ? '#ffeb66'
        : (showDepthRings.value ? depthColor(eq.depth) : markerNeutralStroke(eq.mag))

    for (const offset of worldOffsets) {
      const wrappedLng = eq.lng + offset
      if (!isLngNearView(wrappedLng)) continue

      const circle = L.circleMarker([eq.lat, wrappedLng], {
        radius,
        fillColor: magColor(eq.mag),
        color: strokeColor,
        weight: ringWeight,
        opacity: 0.96,
        fillOpacity: selected ? 0.96 : (eq.mag >= 5 ? 0.85 : 0.75),
        className: newIds.value.has(eq.id) ? 'marker-new' : '',
        renderer: mapRenderer,
      })

      circle.bindTooltip(`<b style="color:${magColor(eq.mag)}">M${formatMag(eq.mag)}</b> ${safeText(eq.place || 'Unknown location')}`, {
        direction: 'top',
        offset: [0, -radius - 4],
        opacity: 0.94,
      })
      circle.on('click', () => {
        selectedEvent.value = eq
        if (isMobile.value) mobileSidebarOpen.value = false
      })
      circle.on('mouseover', function () {
        this.setStyle({ fillOpacity: 0.96, weight: ringWeight + 1 })
      })
      circle.on('mouseout', function () {
        this.setStyle({ fillOpacity: selected ? 0.96 : (eq.mag >= 5 ? 0.85 : 0.75), weight: ringWeight })
      })
      circle.addTo(markerLayer)
    }
  }
  renderSelectedRing()
}

function markerZoomScale(zoom) {
  if (zoom <= 1.5) return 0.86
  if (zoom <= 3) return 0.94
  if (zoom >= 6) return 1.08
  return 1
}

function markerRadius(mag, zoomScale = 1) {
  const value = Number.isFinite(mag) ? mag : 2
  return Math.max(4, Math.min(18, 3.5 + value * 1.85)) * zoomScale
}

function markerStrokeWeight(eq) {
  if (!showDepthRings.value) return eq.mag >= 5 ? 1.8 : 1.2
  if (eq.depth == null || Number.isNaN(Number(eq.depth))) return 1.4
  if (eq.depth <= 30) return 2.4
  if (eq.depth <= 150) return 1.9
  return 1.5
}

function markerNeutralStroke(mag) {
  if (mag >= 6) return 'rgba(255,255,255,0.88)'
  if (mag >= 4) return 'rgba(255,255,255,0.58)'
  return 'rgba(255,255,255,0.34)'
}

function toggleDepthRings() {
  showDepthRings.value = !showDepthRings.value
  nextTick().then(renderMarkers)
}

// --- Tectonic plate boundaries overlay ---
// PB2002 boundaries (Bird, 2003) via fraxen/tectonicplates. One ~220 KB
// fetch, cached in the service worker like any other static asset. Plate
// margins explain most global seismicity, so this single layer makes the
// worldwide epicentre distribution readable at a glance.
let plateLayer = null

async function loadTectonicPlates() {
  if (!map) return
  try {
    const res = await fetchWithTimeout(`${import.meta.env.BASE_URL}data/tectonic-plates.json`, { timeoutMs: 30_000 })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const geo = await res.json()
    if (!map) return
    plateLayer = L.geoJSON(geo, {
      style: {
        color: '#e0703a',
        weight: 1.2,
        opacity: 0.55,
        interactive: false,
      },
      pane: 'overlayPane',
    })
    if (showTectonicPlates.value) plateLayer.addTo(map)
  } catch (err) {
    console.warn('Tectonic plate overlay unavailable:', err.message)
  }
}

function toggleTectonicPlates() {
  showTectonicPlates.value = !showTectonicPlates.value
  if (!map || !plateLayer) return
  if (showTectonicPlates.value) plateLayer.addTo(map)
  else map.removeLayer(plateLayer)
}

function toggleStrongMotionLayer() {
  showStrongMotionLayer.value = !showStrongMotionLayer.value
  if (showStrongMotionLayer.value) {
    startStrongMotionMonitor()
  } else {
    stopStrongMotionMonitor()
  }
}

function startStrongMotionMonitor() {
  if (!map || strongMotionController) return
  strongMotionController = new AbortController()
  const { signal } = strongMotionController
  const poll = async () => {
    await updateStrongMotionImage(signal)
    if (!signal.aborted) strongMotionTimer = setTimeout(poll, STRONG_MOTION_POLL_MS)
  }
  poll()
}

function stopStrongMotionMonitor() {
  strongMotionController?.abort()
  strongMotionController = null
  clearTimeout(strongMotionTimer)
  strongMotionTimer = null
  strongMotionImageUrl.value = ''
  strongMotionLastUrl = ''
  strongMotionStatus.value = 'idle'
  strongMotionTimestamp.value = ''
}

async function updateStrongMotionImage(signal) {
  if (!map || !showStrongMotionLayer.value) return
  strongMotionStatus.value = strongMotionImageUrl.value ? 'live' : 'loading'
  const delays = uniqueDelays([
    strongMotionPreferredDelayMs,
    8_000,
    15_000,
    30_000,
    45_000,
    60_000,
    90_000,
  ])

  for (const delay of delays) {
    const timestamp = kmoniTimestamp(Date.now() - delay)
    const url = kmoniRealtimeIntensityUrl(timestamp)
    if (url === strongMotionLastUrl) {
      strongMotionStatus.value = 'live'
      return
    }
    const ok = await preloadImage(url, KMONI_IMAGE_TIMEOUT_MS, signal)
    if (signal.aborted) return
    if (!ok) continue
    strongMotionPreferredDelayMs = delay
    setStrongMotionImage(url, timestamp)
    return
  }

  strongMotionStatus.value = strongMotionImageUrl.value ? 'live' : 'unavailable'
}

function setStrongMotionImage(url, timestamp) {
  strongMotionImageUrl.value = url
  strongMotionLastUrl = url
  strongMotionTimestamp.value = formatKmoniDisplayTime(timestamp)
  strongMotionStatus.value = 'live'
}

function uniqueDelays(delays) {
  return [...new Set(delays.filter(delay => Number.isFinite(delay) && delay > 0))]
}

function kmoniRealtimeIntensityUrl(timestamp) {
  return `${KMONI_BASE}/${timestamp.slice(0, 8)}/${timestamp}.jma_s.gif`
}

function kmoniTimestamp(ms) {
  const date = new Date(ms + 9 * 60 * 60 * 1000)
  const pad = value => String(value).padStart(2, '0')
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
  ].join('')
}

function formatKmoniDisplayTime(timestamp) {
  if (!timestamp || timestamp.length !== 14) return 'live'
  return `${timestamp.slice(8, 10)}:${timestamp.slice(10, 12)}:${timestamp.slice(12, 14)} JST`
}

function preloadImage(url, timeoutMs, signal) {
  return new Promise((resolve) => {
    const image = new Image()
    let settled = false
    const finish = value => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      image.onload = image.onerror = null
      if (!value) image.removeAttribute('src')
      resolve(value)
    }
    const cancel = () => finish(false)
    const timer = setTimeout(cancel, timeoutMs)
    signal.addEventListener('abort', cancel)
    image.onload = () => finish(true)
    image.onerror = () => finish(false)
    image.src = url
  })
}

function toggleTimeMode() {
  timeMode.value = timeMode.value === 'local' ? 'utc' : 'local'
}

function rebaseReplay() {
  if (!replayEnabled.value) return
  replayLockedBounds.value = lockReplayBounds(baseFilteredEvents.value)
  if (!replayLockedBounds.value) stopReplayPlayback()
}

// User changes reframe the timeline. Background refreshes only fill an empty lock.
watch([searchQuery, depthFilter, sourceMatchFilter, magFilter], rebaseReplay)
watch(baseFilteredEvents, items => {
  if (!items.length) stopReplayPlayback()
  else if (!replayLockedBounds.value) rebaseReplay()
})

function toggleReplay() {
  replayEnabled.value = !replayEnabled.value
  if (replayEnabled.value) {
    clearLiveFocus()
    rebaseReplay()
    replayProgress.value = 0
  } else {
    stopReplayPlayback()
    replayLockedBounds.value = null
    replayProgress.value = 100
  }
  nextTick().then(renderMarkers)
}

function setReplayProgress(value) {
  if (replayEnabled.value && !replayLockedBounds.value && baseFilteredEvents.value.length) {
    replayLockedBounds.value = lockReplayBounds(baseFilteredEvents.value)
  }
  replayProgress.value = Math.max(0, Math.min(100, Number(value) || 0))
  nextTick().then(renderMarkers)
}

let replayTickAt = 0
function advanceReplay() {
  const now = performance.now()
  const elapsed = now - replayTickAt
  replayTickAt = now
  // One full pass takes 30 seconds at 1×, independent of timer throttling.
  setReplayProgress(replayProgress.value + elapsed * replaySpeed.value / 300)
  if (replayProgress.value >= 100) stopReplayPlayback()
}

function startReplayInterval() {
  replayTickAt = performance.now()
  replayTimer = setInterval(advanceReplay, 50)
}

function toggleReplayPlayback() {
  if (!replayEnabled.value || !baseFilteredEvents.value.length) return
  if (replayPlaying.value) {
    advanceReplay()
    stopReplayPlayback()
    return
  }
  if (!replayLockedBounds.value) {
    replayLockedBounds.value = lockReplayBounds(baseFilteredEvents.value)
  }
  if (replayProgress.value >= 100) replayProgress.value = 0
  replayPlaying.value = true
  startReplayInterval()
}

function cycleReplaySpeed() {
  if (replayPlaying.value) advanceReplay()
  const idx = REPLAY_SPEEDS.indexOf(replaySpeed.value)
  replaySpeed.value = REPLAY_SPEEDS[(idx + 1) % REPLAY_SPEEDS.length]
}

function stepReplay(direction) {
  if (!replayEnabled.value || !baseFilteredEvents.value.length) return
  stopReplayPlayback()
  replayProgress.value = stepReplayTargetProgress(baseFilteredEvents.value, replayTime.value, direction, replayBounds.value)
  nextTick().then(renderMarkers)
}

function stopReplayPlayback() {
  replayPlaying.value = false
  if (replayTimer) {
    clearInterval(replayTimer)
    replayTimer = null
  }
}

function resetReplay() {
  stopReplayPlayback()
  replayLockedBounds.value = lockReplayBounds(baseFilteredEvents.value)
  replayProgress.value = 0
  nextTick().then(renderMarkers)
}

async function toggleAudioAlerts() {
  audioAlertsEnabled.value = !audioAlertsEnabled.value
  if (audioAlertsEnabled.value) {
    await ensureAudioContext()
    playAudioAlert('test')
  }
}

async function toggleDesktopNotifications() {
  if (!('Notification' in window)) {
    desktopNotificationsEnabled.value = false
    return
  }
  if (desktopNotificationsEnabled.value) {
    desktopNotificationsEnabled.value = false
    return
  }
  if (Notification.permission === 'granted') {
    desktopNotificationsEnabled.value = true
    return
  }
  if (Notification.permission !== 'denied') {
    const permission = await Notification.requestPermission()
    desktopNotificationsEnabled.value = permission === 'granted'
  }
}

async function ensureAudioContext() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) {
      audioAlertsEnabled.value = false
      return null
    }
    audioContext = new AudioContextClass()
  }
  if (audioContext.state === 'suspended') await audioContext.resume()
  return audioContext
}

async function playAudioAlert(kind = 'alert') {
  if (!audioAlertsEnabled.value) return
  const context = await ensureAudioContext()
  if (!context) return

  const now = context.currentTime
  const volume = context.createGain()
  volume.gain.setValueAtTime(0.0001, now)
  volume.gain.exponentialRampToValueAtTime(kind === 'test' ? 0.035 : 0.055, now + 0.02)
  volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.55)
  volume.connect(context.destination)

  const tones = kind === 'test' ? [660] : [740, 980]
  tones.forEach((frequency, index) => {
    const start = now + index * 0.18
    const oscillator = context.createOscillator()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, start)
    oscillator.connect(volume)
    oscillator.start(start)
    oscillator.stop(start + 0.16)
  })
}

function playFreshEventAudio(items) {
  if (!audioAlertsEnabled.value) return
  if (!items.some(eq => eq.mag >= 5)) return
  const now = Date.now()
  if (now - lastAudioAlertAt < 10_000) return
  lastAudioAlertAt = now
  playAudioAlert('alert')
}

function sendFreshEventNotification(items) {
  if (!desktopNotificationsEnabled.value || !('Notification' in window) || Notification.permission !== 'granted') return
  const event = [...items].sort((a, b) => (b.mag ?? -1) - (a.mag ?? -1))[0]
  if (!event || event.mag < 5) return
  const title = `M${formatMag(event.mag)} earthquake`
  const body = `${event.place || 'Unknown location'} · ${timeAgo(event.time)} · ${event.source || 'Unknown source'}`
  const notification = new Notification(title, {
    body,
    tag: String(event.id || event.time),
    renotify: false,
    silent: audioAlertsEnabled.value,
  })
  notification.onclick = () => {
    window.focus()
    focusEvent(event)
    notification.close()
  }
}

function speakFreshEventAlert(event) {
  if (!audioAlertsEnabled.value || !('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) return
  const mag = formatMag(event.mag)
  const place = event.place || 'unknown location'
  const text = `检测到强震。震级 ${mag}，位置 ${place}。请注意安全，并以官方信息为准。`
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'zh-CN'
    utterance.rate = 0.95
    utterance.pitch = 0.92
    utterance.volume = 0.9
    window.speechSynthesis.speak(utterance)
  } catch {
    // Speech synthesis is best-effort; visual and tone alerts still run.
  }
}

function exportEvents(format) {
  const items = filteredEvents.value
  if (!items.length) return
  const stamp = formatFileStamp()
  if (format === 'geojson') {
    downloadText(
      `global-quake-${stamp}.geojson`,
      JSON.stringify(toGeoJson(items), null, 2),
      'application/geo+json'
    )
    return
  }
  downloadText(
    `global-quake-${stamp}.csv`,
    toCsv(items),
    'text/csv;charset=utf-8'
  )
}

function toGeoJson(items) {
  return {
    type: 'FeatureCollection',
    features: items.map(eq => ({
      type: 'Feature',
      id: eq.id,
      geometry: {
        type: 'Point',
        coordinates: [eq.lng, eq.lat, eq.depth ?? null],
      },
      properties: {
        magnitude: eq.mag ?? null,
        depthKm: eq.depth ?? null,
        place: eq.place || null,
        time: new Date(eq.time).toISOString(),
        source: eq.source || null,
        mmi: eq.mmi ?? null,
        felt: eq.felt ?? null,
        cdi: eq.cdi ?? null,
        tsunami: eq.tsunami || 0,
        url: eq.url || null,
      },
    })),
  }
}

function toCsv(items) {
  const headers = ['id', 'time_utc', 'magnitude', 'depth_km', 'latitude', 'longitude', 'place', 'source', 'mmi', 'felt', 'tsunami', 'url', 'cdi']
  const rows = items.map(eq => [
    eq.id,
    new Date(eq.time).toISOString(),
    eq.mag ?? '',
    eq.depth ?? '',
    eq.lat ?? '',
    eq.lng ?? '',
    eq.place || '',
    eq.source || '',
    eq.mmi ?? '',
    eq.felt ?? '',
    eq.tsunami || 0,
    eq.url || '',
    eq.cdi ?? '',
  ])
  return [headers, ...rows].map(row => row.map(csvEscape).join(',')).join('\n')
}

function csvEscape(value) {
  const text = String(value ?? '')
  if (!/[",\n\r]/.test(text)) return text
  return `"${text.replace(/"/g, '""')}"`
}

function downloadText(filename, content, type) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

let shakeRequestId = 0
async function loadShakeMap(eq) {
  const requestId = ++shakeRequestId
  shakeMap.value = {
    open: true,
    loading: true,
    place: eq.place || 'Selected event',
    imageUrl: '',
    productUrl: eq.url || '',
    error: '',
  }

  if (!eq.detail) {
    shakeMap.value = {
      ...shakeMap.value,
      loading: false,
      error: 'ShakeMap is only available for some USGS events.',
    }
    return
  }

  try {
    const response = await fetchWithTimeout(eq.detail, { timeoutMs: 12_000 })
    if (!response.ok) throw new Error(`USGS detail ${response.status}`)
    const detail = await response.json()
    if (requestId !== shakeRequestId) return
    const product = detail.properties?.products?.shakemap?.[0]
    const contents = product?.contents || {}
    const entries = Object.entries(contents)
    const imageEntry = entries.find(([key]) => /download\/intensity\.(jpg|png)$/i.test(key))
      || entries.find(([key]) => /intensity\.(jpg|png)$/i.test(key))
      || entries.find(([key]) => /download\/stationlist\.(jpg|png)$/i.test(key))

    if (!product || !imageEntry) {
      shakeMap.value = {
        ...shakeMap.value,
        loading: false,
        productUrl: product?.eventsource && product?.eventsourcecode
          ? `https://earthquake.usgs.gov/product/shakemap/${product.eventsource}${product.eventsourcecode}/atlas`
          : (eq.url || ''),
        error: 'No ShakeMap intensity image was published for this event.',
      }
      return
    }

    shakeMap.value = {
      ...shakeMap.value,
      loading: false,
      imageUrl: imageEntry[1].url,
      productUrl: product.properties?.eventsource && product.properties?.eventsourcecode
        ? `https://earthquake.usgs.gov/product/shakemap/${product.properties.eventsource}${product.properties.eventsourcecode}/atlas`
        : (eq.url || imageEntry[1].url),
      error: '',
    }
  } catch (err) {
    if (requestId !== shakeRequestId) return
    shakeMap.value = {
      ...shakeMap.value,
      loading: false,
      error: 'Unable to load ShakeMap right now.',
    }
  }
}

function closeShakeMap() {
  shakeRequestId++
  shakeMap.value.open = false
}

function visibleWorldOffsets() {
  if (!map) return [0]
  const bounds = map.getBounds()
  const minWorld = Math.floor((bounds.getWest() - 180) / 360)
  const maxWorld = Math.ceil((bounds.getEast() + 180) / 360)
  const offsets = []
  for (let world = minWorld; world <= maxWorld; world += 1) offsets.push(world * 360)
  return offsets
}

function isLngNearView(lng) {
  if (!map) return true
  const bounds = map.getBounds()
  return lng >= bounds.getWest() - 80 && lng <= bounds.getEast() + 80
}

function focusEvent(eq, options = {}) {
  if (!map || eq.lat == null || eq.lng == null) return
  selectedEvent.value = eq
  if (isMobile.value && mobileSidebarOpen.value) closeMobileDrawer()
  const mag = Number.isFinite(eq.mag) ? eq.mag : 3
  const zoom = options.zoom ?? Math.max(6, 8 - mag * 0.4)
  const duration = options.duration ?? 0.9
  map.flyTo([eq.lat, eq.lng], zoom, { duration })
}

watch(selectedEvent, (eq) => {
  nextTick().then(() => {
    renderMarkers()
    if (!eq || !sidebarListRef.value) return
    const card = sidebarListRef.value.querySelector(`[data-eq-id="${CSS.escape(String(eq.id))}"]`)
    card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  })
})

watch([searchQuery, depthFilter, sourceMatchFilter, sortBy, magFilter], () => {
  listLimit.value = LIST_PAGE_SIZE
  nextTick().then(renderMarkers)
})

function renderEpicenterEffect(eq) {
  if (!effectLayer || eq?.lat == null || eq?.lng == null) return
  clearEpicenterEffect()
  const icon = L.divIcon({
    className: 'quake-wave-icon',
    html: `
      <span class="quake-wave-ring ring-one"></span>
      <span class="quake-wave-ring ring-two"></span>
      <span class="quake-wave-ring ring-three"></span>
      <span class="quake-wave-core"></span>
    `,
    iconSize: [260, 260],
    iconAnchor: [130, 130],
  })
  epicenterEffectMarker = L.marker([eq.lat, eq.lng], {
    icon,
    interactive: false,
    keyboard: false,
    zIndexOffset: 1200,
  }).addTo(effectLayer)
  renderSeismicWavefronts(eq)
  seismicWaveTimer = setInterval(() => renderSeismicWavefronts(eq), 1000)
}

function clearEpicenterEffect() {
  if (epicenterEffectMarker && effectLayer) {
    effectLayer.removeLayer(epicenterEffectMarker)
  }
  epicenterEffectMarker = null
  clearSeismicWavefronts()
}

function renderSeismicWavefronts(eq) {
  if (!effectLayer || eq?.lat == null || eq?.lng == null || !Number.isFinite(eq.time)) return
  const elapsedSeconds = Math.max(0, (Date.now() - eq.time) / 1000)
  const pRadius = Math.min(3_200_000, elapsedSeconds * P_WAVE_KM_PER_SEC * 1000)
  const sRadius = Math.min(2_200_000, elapsedSeconds * S_WAVE_KM_PER_SEC * 1000)
  const latLng = [eq.lat, eq.lng]

  if (!pWaveCircle) {
    pWaveCircle = L.circle(latLng, {
      radius: pRadius,
      color: '#6edcff',
      weight: 2,
      opacity: 0.82,
      fill: false,
      interactive: false,
      dashArray: '8 7',
      className: 'seismic-wave seismic-wave-p',
    }).addTo(effectLayer)
  } else {
    pWaveCircle.setLatLng(latLng)
    pWaveCircle.setRadius(pRadius)
  }

  if (!sWaveCircle) {
    sWaveCircle = L.circle(latLng, {
      radius: sRadius,
      color: '#ff9b22',
      weight: 3,
      opacity: 0.9,
      fill: false,
      interactive: false,
      className: 'seismic-wave seismic-wave-s',
    }).addTo(effectLayer)
  } else {
    sWaveCircle.setLatLng(latLng)
    sWaveCircle.setRadius(sRadius)
  }
}

function clearSeismicWavefronts() {
  if (seismicWaveTimer) {
    clearInterval(seismicWaveTimer)
    seismicWaveTimer = null
  }
  if (pWaveCircle && effectLayer) effectLayer.removeLayer(pWaveCircle)
  if (sWaveCircle && effectLayer) effectLayer.removeLayer(sWaveCircle)
  pWaveCircle = null
  sWaveCircle = null
}

function convertJmaScale(scale) {
  return jmaScaleToIntensity(scale).mmi
}

function jmaIntensityLabel(scale) {
  return jmaScaleToIntensity(scale).label
}

/**
 * Handle a P2PQuake code-556 early-warning bulletin.
 *
 * Structure (verified against the live history API):
 *   { cancelled, earthquake: { hypocenter, originTime, arrivalTime },
 *     areas: [{ name, pref, scaleFrom, scaleTo, arrivalTime, kindCode }] }
 *
 * 551 only reports one whole-country maxScale; 556 is the one that carries a
 * per-prefecture intensity + wave-arrival table. This is live information,
 * not a certified EEW service.
 */
function handleEewBulletin(msg) {
  const eq = msg.earthquake || {}
  const hypocenter = eq.hypocenter || {}
  const areas = (msg.areas || []).map(area => {
    const maxScale = Math.max(Number(area.scaleFrom) || 0, Number(area.scaleTo) || 0)
    return {
      name: area.name || area.pref || 'Unknown area',
      pref: area.pref || null,
      scaleFrom: area.scaleFrom,
      scaleTo: area.scaleTo,
      mmi: convertJmaScale(maxScale),
      intensityLabel: jmaIntensityLabel(maxScale),
      arrivalTime: area.arrivalTime || null,
    }
  })
    .filter(area => Number.isFinite(area.mmi) && area.mmi > 1)
    .sort((a, b) => b.mmi - a.mmi)

  const maxMmi = areas[0]?.mmi ?? 0
  const now = Date.now()

  eew.value = {
    id: `eew-${msg.id || eq.originTime || now}`,
    lat: hypocenter.latitude,
    lng: hypocenter.longitude,
    depth: hypocenter.depth,
    place: hypocenter.name || hypocenter.reduceName || 'Japan',
    originTime: eq.originTime || msg.time || null,
    arrivalTime: eq.arrivalTime || null,
    cancelled: msg.cancelled === true,
    issuedAt: now,
    maxMmi,
    areas,
  }
  eewHistory.value = [eew.value, ...eewHistory.value].slice(0, 12)

  sourceHealth.value.jma = 'live'

  // Only push an audible/visual alert for shake worth seeing.
  if (!msg.cancelled && maxMmi >= 3) {
    const pseudo = {
      id: eew.value.id,
      mag: maxMmi >= 6 ? 5.5 : 4.5,
      time: now,
      place: eew.value.place,
      source: 'JMA EEW',
      mmi: maxMmi,
    }
    playFreshEventAudio([pseudo])
    sendFreshEventNotification([pseudo])
  }
}

function sourceCount(sourceLabel) {
  return String(sourceLabel || '').split(' + ').filter(Boolean).length
}

function sourceHealthText(key) {
  const label = (sourceOptions.find(item => item.key === key) || {}).label || key
  const state = sourceHealth.value[key]
  const lastOk = sourceLastOk.value[key] ? ` · last OK ${new Date(sourceLastOk.value[key]).toLocaleTimeString()}` : ''
  if (state === 'error') return `${label}: last request failed${lastOk}`
  if (state === 'stale') return `${label}: no data for over 3 minutes${lastOk}`
  if (state === 'empty') return `${label}: no events in this window`
  if (state === 'ok') return `${label}: delivering events${lastOk}`
  if (key === 'jma') return p2pConnected.value ? 'JMA: connected' : 'JMA: connecting'
  return `${label}: not checked yet`
}

/**
 * Great-circle distance in km. Used to turn a P/S wave speed into an arrival
 * time for the user's own location.
 */
async function toggleLocate() {
  if (locateEnabled.value) {
    locateEnabled.value = false
    userLocation.value = null
    waveStatus.value = null
    return
  }
  if (!('geolocation' in navigator)) {
    waveStatus.value = { status: 'unavailable', note: 'Geolocation is not available in this browser.' }
    return
  }
  try {
    const pos = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        timeout: LOCATE_TIMEOUT_MS,
        maximumAge: 300_000,
      })
    })
    userLocation.value = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }
    locateEnabled.value = true
  } catch (err) {
    locateEnabled.value = false
    userLocation.value = null
    waveStatus.value = {
      status: 'unavailable',
      note: `Location permission was denied or timed out (${err?.message || err.code || 'unknown'}).`,
    }
  }
}



function isAlertableNewEvent(eq, now = Date.now()) {
  if (!Number.isFinite(eq?.time)) return false
  return eq.time <= now + 2 * 60 * 1000 && now - eq.time <= ALERT_EVENT_MAX_AGE_MS
}

function pushNewAlerts(items) {
  const freshAlerts = items.filter(eq => isAlertableNewEvent(eq)).sort((a, b) => b.time - a.time)
  if (!freshAlerts.length) return

  newAlerts.value = [...freshAlerts, ...newAlerts.value].slice(0, 5)
  playFreshEventAudio(freshAlerts)
  sendFreshEventNotification(freshAlerts)
  triggerLiveFocus(freshAlerts)
  alertTimers.forEach(clearTimeout)
  alertTimers = []
  alertTimers.push(setTimeout(() => { newAlerts.value = [] }, ALERT_DISPLAY_MS))

  const ids = new Set(newIds.value)
  freshAlerts.forEach(eq => ids.add(eq.id))
  newIds.value = ids
  alertTimers.push(setTimeout(() => {
    newIds.value = new Set()
    nextTick().then(renderMarkers)
  }, NEW_MARKER_MS))
}

function triggerLiveFocus(items) {
  if (!liveFocusEnabled.value || replayEnabled.value) return
  const event = [...items]
    .filter(eq => eq.mag >= 5 && eq.lat != null && eq.lng != null)
    .sort((a, b) => (b.mag ?? -1) - (a.mag ?? -1))[0]
  if (!event) return

  liveFocusEvent.value = event
  selectedEvent.value = event
  if (isMobile.value) mobileSidebarOpen.value = false
  if (liveFocusTimer) clearTimeout(liveFocusTimer)

  const mag = Number.isFinite(event.mag) ? event.mag : 5
  const zoom = Math.max(5.8, Math.min(7.4, 8.15 - mag * 0.18))
  focusEvent(event, { zoom, duration: 1.35, popup: false })
  renderEpicenterEffect(event)
  speakFreshEventAlert(event)
  nextTick().then(renderMarkers)

  liveFocusTimer = setTimeout(() => {
    liveFocusEvent.value = null
    clearEpicenterEffect()
    liveFocusTimer = null
  }, 45_000)
}

function clearLiveFocus() {
  liveFocusEvent.value = null
  clearEpicenterEffect()
  if (liveFocusTimer) {
    clearTimeout(liveFocusTimer)
    liveFocusTimer = null
  }
}

function rebuildMergedEvents(feed = currentFeed.value) {
  const activeJma = selectedSources.value.includes('jma')
    ? jmaLiveEvents.filter(eq => matchesWindow(eq, feed))
    : []
  const combined = dedupeEvents([...catalogEventsRaw, ...activeJma])
  const filtered = combined.filter(eq => matchesWindow(eq, feed))
  events.value = filtered
  selectedEvent.value = reconcileSelectedEvent(selectedEvent.value, filtered, {
    preserveMissing: !suppressNextFreshAlerts,
  })
}

async function loadData() {
  const now = Date.now()
  if (now - lastFetchTime < CATALOG_POLL_MS) return
  const requestId = ++loadRequestId
  const feed = currentFeed.value
  const sourceKeys = [...selectedSources.value]

  try {
    requestFailed.value = false
    loadingData.value = true
    lastFetchTime = now

    const snapshot = await fetchCatalogEvents(feed, sourceKeys)
    if (requestId !== loadRequestId) return

    // Commit health and data together, only for the most recent selection.
    const { events: catalogEvents, health, time, usedFallback } = snapshot
    sourceHealth.value = { ...sourceHealth.value, ...health }
    for (const key of Object.keys(health)) {
      if (health[key] === 'ok') sourceLastOk.value[key] = time
    }
    markStaleSources()
    const catalogs = sourceKeys.filter(key => key !== 'jma')
    const allFailed = catalogs.length && catalogs.every(key => health[key] === 'error')
    usingCachedFallback.value = Boolean(usedFallback)

    if (allFailed && !catalogEvents.length && !suppressNextFreshAlerts) return

    const seen = new Set()
    const fresh = []

    for (const eq of catalogEvents) {
      if (!eq?.id || seen.has(eq.id)) continue
      seen.add(eq.id)
      if (!knownIds.has(eq.id)) {
        rememberId(eq.id, knownIds)
        fresh.push(eq)
      }
    }

    catalogEventsRaw = catalogEvents
    rebuildMergedEvents(feed)

    if (catalogs.length && !allFailed) {
      const complete = !usedFallback && catalogs.every(key => ['ok', 'empty'].includes(health[key]))
      if (complete) lastSuccessfulAt.value = Math.max(lastSuccessfulAt.value, time)
      else lastPartialAt.value = time
    }
    if (suppressNextFreshAlerts) rebaseReplay()

    if (fresh.length > 0 && initialLoadDone && !suppressNextFreshAlerts) pushNewAlerts(fresh)
    suppressNextFreshAlerts = false
    initialLoadDone = true

    await nextTick()
    renderMarkers()
  } catch (err) {
    if (requestId !== loadRequestId) return
    console.error('Failed to fetch earthquake data:', err)
    requestFailed.value = true
  } finally {
    if (requestId === loadRequestId) loadingData.value = false
  }
}

async function fetchCatalogEvents(feed, sourceKeys = selectedSources.value) {
  const sourceSet = new Set(sourceKeys)
  const windowHours = hoursForFeed(feed)
  const cacheKey = `${feed}|${sourceKeys.filter(source => source !== 'jma').sort().join(',')}`
  const cached = feedCache.get(cacheKey)
  if (cached && Date.now() - cached.time < FEED_CACHE_MS) {
    return { ...cached, usedFallback: false, events: cached.events.filter(eq => matchesWindow(eq, feed)) }
  }

  if (sourceKeys.some(key => key !== 'jma')) lastAttemptAt.value = Date.now()

  // Track each source individually so a source that fails (or returns an
  // empty table) is visible in the UI instead of silently reporting zero
  // events while still being listed as active. On failure, degrade gracefully
  // using that source's last cached snapshot within the active window.
  const health = { usgs: 'idle', emsc: 'idle', gfz: 'idle', geonet: 'idle' }
  const tasks = []
  let usedFallback = false

  const addTask = (key, promiseFactory) => {
    tasks.push(withRetry(promiseFactory)
      .then(items => {
        health[key] = items.length > 0 ? 'ok' : 'empty'
        sourceCache.set(`${feed}|${key}`, { time: Date.now(), events: items })
        return items
      })
      .catch(err => {
        health[key] = 'error'
        console.warn(`${key.toUpperCase()} source failed after retries:`, err)
        const fallback = sourceCache.get(`${feed}|${key}`)
        if (fallback?.events?.length) {
          usedFallback = true
          return fallback.events.filter(eq => matchesWindow(eq, feed))
        }
        return []
      }))
  }

  // Keep the last raw USGS FeatureCollection so a 304 Not Modified can reuse
  // it instead of re-downloading (all_week is ~1.5 MB).
  const usgsFeedKey = feed
  const knownUsgs = rawUsgsCache.get(usgsFeedKey)

  if (sourceSet.has('usgs')) {
    addTask('usgs', () => fetchUSGS(feed, { cached: knownUsgs })
      .then(data => {
        rawUsgsCache.set(usgsFeedKey, data)
        return (data.features || []).map(feature => normalizeEvent(feature, 'usgs'))
      }))
  }
  if (sourceSet.has('emsc')) {
    const start = new Date(Date.now() - windowHours * 60 * 60 * 1000).toISOString()
    addTask('emsc', () => fetchEMSC({ start, minmag: fdsnMinMag(feed), limit: sourceLimit(feed) })
      .then(features => (features || []).map(feature => normalizeEvent(feature, 'emsc'))))
  }
  if (sourceSet.has('gfz')) {
    const start = new Date(Date.now() - windowHours * 60 * 60 * 1000).toISOString()
    addTask('gfz', () => fetchGFZ({ start, minmag: fdsnMinMag(feed), limit: sourceLimit(feed) })
      .then(features => (features || []).map(feature => normalizeEvent(feature, 'gfz'))))
  }
  if (sourceSet.has('geonet')) {
    const start = new Date(Date.now() - windowHours * 60 * 60 * 1000).toISOString()
    addTask('geonet', () => fetchGeoNet({ start, limit: feed === 'all_week' ? 350 : 180 })
      .then(features => (features || []).map(feature => normalizeEvent(feature, 'geonet'))))
  }

  const merged = dedupeEvents((await Promise.all(tasks)).flat())
  const snapshot = { time: Date.now(), events: merged.filter(eq => matchesWindow(eq, feed)), health, usedFallback }
  // Retry failed feeds next poll. Cache hits retain the original timestamp.
  if (!Object.values(health).includes('error')) feedCache.set(cacheKey, snapshot)
  return snapshot
}

// FDSN query limits are provider-specific. Only the named M4.5+ window
// imposes a magnitude floor on every provider, including live JMA reports.
function matchesWindow(eq, feed) {
  return inCatalogWindow(eq, Date.now() - hoursForFeed(feed) * 3600000, feed === '4.5_week' ? 4.5 : null)
}

/**
 * Promote a source from 'ok' to 'stale' when it has not delivered data for
 * STALE_SOURCE_MS. This catches a source that silently stops answering
 * (DNS failure, rate limit, upstream outage) — a plain success/failure flag
 * would keep reporting 'ok' forever after the last successful poll.
 */
function markStaleSources() {
  const now = Date.now()
  let changed = false
  const next = { ...sourceHealth.value }
  for (const key of Object.keys(sourceLastOk.value)) {
    if (next[key] === 'ok' && sourceLastOk.value[key] && now - sourceLastOk.value[key] > STALE_SOURCE_MS) {
      next[key] = 'stale'
      changed = true
    }
  }
  if (changed) sourceHealth.value = next
}

function hoursForFeed(feed) {
  return (catalogWindows.find(item => item.key === feed) || catalogWindows[1]).hours
}

function fdsnMinMag(feed) {
  // Keep the secondary catalogs aligned with the USGS feed's magnitude floor,
  // otherwise a "M4.5+ past 7 days" window would still pull M2 events from
  // EMSC/GFZ and the merged list would contradict its own label.
  if (feed === '4.5_week') return 4.5
  if (feed === 'all_week') return 2.5
  return 2
}

function sourceLimit(feed) {
  if (feed === 'all_week') return 500
  if (feed === '4.5_week') return 300
  if (feed === 'all_day') return 250
  return 80
}



function connectP2PQuake() {
  if (p2pSocket) return
  if (p2pReconnectTimer) {
    clearTimeout(p2pReconnectTimer)
    p2pReconnectTimer = null
  }
  try {
    p2pSocket = new WebSocket(P2PQUAKE_WS)
    p2pSocket.onopen = () => { p2pConnected.value = true }
    p2pSocket.onmessage = (message) => {
      try {
        const msg = JSON.parse(message.data)
        if (!selectedSources.value.includes('jma')) return
        if (msg.code === P2P_QUAKE_MSG.EARLY_WARNING) {
          handleEewBulletin(msg)
          return
        }
        if (msg.code !== P2P_QUAKE_MSG.EARTHQUAKE || !msg.earthquake) return
        const eq = msg.earthquake
        const report = normalizeJmaReport(msg)
        if (!report || !matchesWindow(report, currentFeed.value)) return
        const id = `p2p-${msg.id || eq.id || eq.time || Date.now()}`
        if (knownIds.has(id)) return
        rememberId(id, knownIds)
        const scale = eq.maxScale ?? null
        const event = {
          id,
          lat: report.lat,
          lng: report.lng,
          depth: report.depth,
          mag: report.mag,
          place: report.place || 'Japan region',
          time: report.time,
          source: 'JMA',
          mmi: convertJmaScale(scale),
          // JMA intensity grade (弱/やや強い/…) — 551 carries only one
          // scalar, so this is the whole-country max, not a map.
          intensityLabel: jmaIntensityLabel(scale),
          // JMA tsunami flags are literal strings: 'None', 'Unknown', 'Issued',
          // 'Advisory', 'Warning'.
          tsunami: (eq.domesticTsunami && eq.domesticTsunami !== 'None' && eq.domesticTsunami !== 'Unknown')
            ? eq.domesticTsunami : 0,
          foreignTsunami: eq.foreignTsunami || null,
        }
        jmaLiveEvents = [event, ...jmaLiveEvents].slice(0, 200)
        rebuildMergedEvents(currentFeed.value)
        pushNewAlerts([event])
        nextTick().then(renderMarkers)
      } catch {
        // Ignore malformed real-time messages.
      }
    }
    p2pSocket.onclose = () => {
      p2pConnected.value = false
      p2pSocket = null
      if (!p2pReconnectTimer) {
        p2pReconnectTimer = setTimeout(() => {
          p2pReconnectTimer = null
          connectP2PQuake()
        }, 10_000)
      }
    }
    p2pSocket.onerror = () => p2pSocket?.close()
  } catch {
    p2pConnected.value = false
    // WebSocket not available in this browser.
  }
}

function switchFeed(feed) {
  currentFeed.value = feed
  lastFetchTime = 0
  suppressNextFreshAlerts = true
  newAlerts.value = []
  newIds.value = new Set()
  loadData()
}

function toggleSource(source) {
  if (source === 'jma') {
    const enabled = selectedSources.value.includes(source)
    selectedSources.value = enabled
      ? selectedSources.value.filter(item => item !== source)
      : [...selectedSources.value, source]
    rebuildMergedEvents(currentFeed.value)
    rebaseReplay()
    nextTick().then(renderMarkers)
    return
  }

  selectedSources.value = selectedSources.value.includes(source)
    ? selectedSources.value.filter(item => item !== source)
    : [...selectedSources.value, source]
  lastFetchTime = 0
  suppressNextFreshAlerts = true
  newAlerts.value = []
  newIds.value = new Set()
  loadData()
}

function resetView() {
  if (!map) return
  selectedEvent.value = null
  map.setView([20, 0], 2, { animate: true })
}

function isLocalPreviewHost() {
  return ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
}

/**
 * Pause catalog polling while the tab is hidden.
 *
 * The setInterval kept firing in background tabs — a tab left open overnight
 * re-downloaded the catalog every minute for nothing, and for all_week that is
 * ~1.5 MB a time (before the conditional-request change).
 */
function handleVisibilityChange() {
  if (document.hidden) {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    if (replayPlaying.value) stopReplayPlayback()
  } else {
    // Catch up immediately on return, then resume the normal cadence.
    if (!pollTimer) pollTimer = setInterval(loadData, CATALOG_POLL_MS)
    lastFetchTime = 0
    loadData()
  }
}

function handleGlobalKeydown(event) {
  if (event.key !== 'Escape') return
  if (shakeMap.value.open) {
    closeShakeMap()
  } else if (isMobile.value && mobileSidebarOpen.value) {
    closeMobileDrawer()
  } else if (selectedEvent.value) {
    selectedEvent.value = null
  } else if (liveFocusEvent.value) {
    clearLiveFocus()
  }
}

function triggerDemoMajorAlert() {
  const event = {
    id: `demo-major-${Date.now()}`,
    lat: 38.32,
    lng: 142.37,
    depth: 24,
    mag: 6.6,
    place: 'off the east coast of Honshu, Japan',
    time: Date.now(),
    source: 'Demo',
    mmi: 5,
    tsunami: 0,
  }
  rememberId(event.id, knownIds)
  events.value = [event, ...events.value.filter(eq => eq.id !== event.id)]
  pushNewAlerts([event])
  nextTick().then(renderMarkers)
}

onMounted(() => {
  loadSettings()
  checkMobile()
  initMap()
  loadTectonicPlates()
  loadData()
  connectP2PQuake()
  if (showStrongMotionLayer.value) startStrongMotionMonitor()
  pollTimer = setInterval(loadData, CATALOG_POLL_MS)
  window.addEventListener('resize', checkMobile)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  document.addEventListener('keydown', handleGlobalKeydown)
  if (isLocalPreviewHost()) {
    window.__GLOBAL_QUAKE_TEST__ = {
      triggerMajorAlert: triggerDemoMajorAlert,
    }
    if (new URLSearchParams(window.location.search).has('demoAlert')) {
      alertTimers.push(setTimeout(triggerDemoMajorAlert, 1200))
    }
  }
})

onBeforeUnmount(() => {
  loadRequestId++
  closeShakeMap()
  if (pollTimer) clearInterval(pollTimer)
  stopReplayPlayback()
  clearTimeout(settingsSaveTimer)
  if (copiedCoordsTimer) clearTimeout(copiedCoordsTimer)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  document.removeEventListener('keydown', handleGlobalKeydown)
  if (resizeObserver) resizeObserver.disconnect()
  if (p2pReconnectTimer) clearTimeout(p2pReconnectTimer)
  if (p2pSocket) {
    p2pSocket.onmessage = null
    p2pSocket.onclose = null
    p2pSocket.close()
  }
  stopStrongMotionMonitor()
  if (plateLayer && map) map.removeLayer(plateLayer)
  if (audioContext) audioContext.close()
  if (liveFocusTimer) clearTimeout(liveFocusTimer)
  clearEpicenterEffect()
  map?.remove()
  map = null
  alertTimers.forEach(clearTimeout)
  window.removeEventListener('resize', checkMobile)
  if (isLocalPreviewHost()) delete window.__GLOBAL_QUAKE_TEST__
})
</script>

<style>
.app {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: #e6ecf8;
  color-scheme: dark;
  height: 100vh;
  height: 100dvh;
  display: flex;
  position: relative;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.icon-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  -webkit-tap-highlight-color: transparent;
}
.ui-icon {
  width: 18px;
  height: 18px;
  flex: 0 0 auto;
}
.ui-icon-sm {
  width: 15px;
  height: 15px;
  flex: 0 0 auto;
}
.ui-icon-xs {
  width: 13px;
  height: 13px;
  flex: 0 0 auto;
}
.stats-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  min-height: 46px;
  padding: 6px 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  background: rgba(13, 17, 29, 0.96);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(180, 200, 235, 0.14);
}
.stats-title {
  margin: 0;
  font-size: 17px;
  font-weight: 760;
  display: flex;
  align-items: center;
  gap: 7px;
  white-space: nowrap;
  color: #f4f7ff;
}
.brand-mark {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #9ee7ff 0 22%, #4da6ff 23% 50%, #1f6f55 51% 75%, #14384a 76%);
  box-shadow: 0 0 16px rgba(77,166,255,0.45);
}
.stats-info {
  display: flex;
  gap: 6px;
  align-items: center;
  flex: 1;
  flex-wrap: nowrap;
  min-width: 0;
}
.stat-badge {
  min-height: 24px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 6px;
  background: rgba(255,255,255,0.08);
  border: 1px solid rgba(180, 200, 235, 0.1);
  color: #dde5f5;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.stat-label {
  color: #a4b3cc;
  font-size: 10px;
  font-weight: 650;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
.stat-badge.stat-m5 { color: #ffbd4a; background: rgba(255,170,0,0.14); border-color: rgba(255,170,0,0.22); }
.stat-badge.stat-m7 { color: #ff7a7a; background: rgba(255,68,68,0.14); border-color: rgba(255,68,68,0.25); }
.stat-badge.stat-jma { color: #b7c2d6; }
.stat-badge.stat-jma.live { color: #8fe7ff; background: rgba(55,212,216,0.12); border-color: rgba(55,212,216,0.24); }
.stat-badge.stat-time { color: #b7c2d6; }
.stat-live { font-weight: 750; }
.stat-live.partial { color: #ffd28e; }
.stat-live.partial .live-dot { background: #ffb54e; }
.stat-live.offline { color: #ff9d9d; border-color: rgba(255, 90, 90, 0.35); }
.stat-live.offline .live-dot { background: #ff5a5a; }
.live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #9aa4b6;
}
.stat-live.live .live-dot {
  background: #62ff73;
  box-shadow: 0 0 10px rgba(98,255,115,0.65);
}
.back-link {
  margin-left: auto;
  color: #aad5ff;
  font-size: 13px;
  font-weight: 550;
  text-decoration: none;
  white-space: nowrap;
  padding: 6px 2px;
}
.back-link:hover { text-decoration: underline; }
.hamburger {
  display: none;
  position: relative;
  width: 40px;
  height: 40px;
  border: 1px solid rgba(180,200,235,0.22);
  border-radius: 7px;
  background: rgba(255,255,255,0.08);
  color: #eef3ff;
  cursor: pointer;
}
.hamburger-badge {
  position: absolute;
  top: 2px;
  right: 2px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #ff6600;
  color: #0b1220;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
}
.reset-btn {
  position: absolute;
  right: 10px;
  bottom: 80px;
  z-index: 1001;
  width: 34px;
  height: 34px;
  border-radius: 7px;
  border: 1px solid rgba(180,200,235,0.22);
  background: rgba(15,19,32,0.94);
  color: #e2e8f7;
  cursor: pointer;
}
.reset-btn:hover { background: rgba(28,36,58,0.96); }
.offline-bar {
  position: absolute;
  top: 50px;
  left: 42px;
  right: 0;
  z-index: 996;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  background: rgba(70,20,20,0.92);
  border-bottom: 1px solid rgba(255,90,90,0.3);
  color: #ffb0b0;
  font-size: 11.5px;
  font-weight: 600;
}
.offline-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ff5a5a;
  flex: 0 0 auto;
  animation: offlineBlink 1.4s ease-in-out infinite;
}
@keyframes offlineBlink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.25; }
}
@media (max-width: 767px) {
  .offline-bar { left: 0; font-size: 11px; padding: 4px 8px; }
}
.alert-bar {
  position: absolute;
  top: 46px;
  left: 42px;
  right: 0;
  z-index: 1000;
  display: flex;
  gap: 16px;
  overflow-x: auto;
  padding: 6px 14px;
  background: rgba(40,20,10,0.95);
  border-bottom: 1px solid rgba(255,136,0,0.2);
  animation: alertSlideIn 0.3s ease;
  transition: left 0.3s ease;
}
.alert-bar.shifted { left: 320px; }
.alert-item {
  font-size: 12px;
  color: #ffcc88;
  white-space: nowrap;
}
.alert-tag {
  margin: 0 4px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(55,212,216,0.12);
  color: #8fe7ff;
  font-size: 10px;
  font-weight: 700;
}
@keyframes alertSlideIn {
  from { transform: translateY(-100%); }
  to { transform: translateY(0); }
}
.strong-motion-panel {
  position: absolute;
  top: 58px;
  right: 12px;
  z-index: 1001;
  width: 300px;
  border-radius: 8px;
  border: 1px solid rgba(255,255,255,0.1);
  background: rgba(11,14,24,0.94);
  box-shadow: 0 16px 42px rgba(0,0,0,0.44);
  backdrop-filter: blur(14px);
  overflow: hidden;
}
/* When the Japan EEW panel is showing it occupies this corner (top 46,
   height ~200px); drop the sensor panel below it so both stay visible. */
.eew-visible .strong-motion-panel {
  top: 270px;
}
/* Small screens: fit the overlay panels inside the viewport, above the
   safe-area inset, so none of them overflow or collide with browser chrome. */
@media (max-width: 767px) {
  .eew-panel {
    right: 10px;
    left: 10px;
    width: auto;
    max-height: 40vh;
  }
  .wave-panel {
    width: auto;
    left: 10px;
    right: 10px;
  }
  .strong-motion-panel {
    right: 10px;
    left: 10px;
    width: auto;
  }
  .eew-visible .strong-motion-panel {
    top: auto;
    bottom: max(10px, env(safe-area-inset-bottom));
  }
}
.strong-motion-head {
  min-height: 42px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-bottom: 1px solid rgba(255,255,255,0.08);
}
.strong-motion-title {
  color: #eef3ff;
  font-size: 12px;
  font-weight: 820;
}
.strong-motion-time {
  margin-top: 2px;
  color: #8fe7ff;
  font-size: 10px;
  font-weight: 700;
}
.strong-motion-close {
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 6px;
  background: rgba(255,255,255,0.08);
  color: #cbd3e3;
  cursor: pointer;
}
.strong-motion-frame {
  min-height: 182px;
  display: grid;
  place-items: center;
  background: #05070d;
}
.strong-motion-frame img {
  display: block;
  width: 100%;
  height: auto;
}
.strong-motion-state {
  padding: 24px;
  color: #8f98aa;
  font-size: 12px;
}
.sidebar {
  position: absolute;
  top: 46px;
  left: 0;
  bottom: 0;
  z-index: 999;
  width: 324px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: rgba(13, 17, 30, 0.96);
  backdrop-filter: blur(12px);
  border-right: 1px solid rgba(180,200,235,0.14);
  transition: transform 0.28s ease, width 0.28s ease, opacity 0.2s ease;
}
.sidebar.collapsed { width: 42px; }
.sidebar-header {
  min-height: 52px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 10px 9px 12px;
  border-bottom: 1px solid rgba(180,200,235,0.1);
}
.sidebar-header h2 {
  margin: 0;
  font-size: 14px;
  font-weight: 740;
  color: #f1f5ff;
  white-space: nowrap;
}
.sidebar-header p {
  margin: 3px 0 0;
  color: #a4b3cc;
  font-size: 11px;
  line-height: 1.3;
}
.sidebar.collapsed .sidebar-header {
  justify-content: center;
  padding: 8px 0;
}
.sidebar.collapsed .sidebar-header h2,
.sidebar.collapsed .sidebar-header p {
  display: none;
}
.toggle-btn {
  width: 32px;
  height: 32px;
  flex: 0 0 auto;
  border-radius: 7px;
  border: 1px solid rgba(180,200,235,0.2);
  background: rgba(255,255,255,0.07);
  color: #dde5f5;
  cursor: pointer;
}
.toggle-btn:hover { background: rgba(255,255,255,0.13); }
.sidebar-toolbar {
  padding: 8px 10px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 7px;
  border-bottom: 1px solid rgba(180,200,235,0.1);
}
.search-box {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
}
.search-icon {
  position: absolute;
  left: 9px;
  width: 14px;
  height: 14px;
  color: #97a6c1;
  pointer-events: none;
}
.search-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 34px;
  padding: 6px 30px 6px 30px;
  border-radius: 7px;
  border: 1px solid rgba(180,200,235,0.22);
  background: rgba(255,255,255,0.06);
  color: #edf2ff;
  font-size: 12.5px;
}
.search-input::placeholder {
  color: #93a2bd;
}
.search-clear {
  position: absolute;
  right: 4px;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #a9b7d0;
  cursor: pointer;
}
.search-clear:hover { color: #fff; background: rgba(255,255,255,0.1); }
.toolbar-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}
.toolbar-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 30px;
  padding: 0 7px;
  border-radius: 6px;
  border: 1px solid rgba(180,200,235,0.18);
  background: rgba(255,255,255,0.06);
  color: #cfd9ec;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.toolbar-btn:hover { background: rgba(255,255,255,0.11); }
.toolbar-btn.active {
  color: #8fd3ff;
  border-color: rgba(77,166,255,0.45);
  background: rgba(77,166,255,0.16);
}
.filter-count-pill {
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: #4da6ff;
  color: #091322;
  font-size: 10px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.sort-group {
  margin-left: auto;
  display: inline-flex;
  flex: 0 0 auto;
  padding: 2px;
  border-radius: 6px;
  border: 1px solid rgba(180,200,235,0.18);
  background: rgba(255,255,255,0.04);
}
.sort-btn {
  min-height: 26px;
  padding: 0 6px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #a5b4ce;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.sort-btn.active {
  background: rgba(77,166,255,0.22);
  color: #e6f3ff;
}
.sidebar-filters {
  padding: 9px 10px 14px;
  max-height: 55dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
  scrollbar-color: rgba(140, 175, 230, 0.35) transparent;
  border-bottom: 1px solid rgba(180,200,235,0.16);
  box-shadow: inset 0 -10px 12px -10px rgba(0, 0, 0, 0.55);
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px;
}
.sidebar-filters::-webkit-scrollbar {
  width: 5px;
}
.sidebar-filters::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(140, 175, 230, 0.35);
}
.filter-field { min-width: 0; }
.source-field,
.layer-field,
.quick-field { grid-column: 1 / -1; }
.select-label {
  display: block;
  margin-bottom: 4px;
  color: #a4b3cc;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}
.select-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}
.select-label-row .select-label { margin-bottom: 0; }
.filter-select {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 32px;
  padding: 5px 22px 5px 8px;
  border-radius: 6px;
  border: 1px solid rgba(180,200,235,0.22);
  background: #171e32;
  color: #e5ecfa;
  font-size: 12px;
  text-overflow: ellipsis;
}
.source-toggles {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.source-toggle,
.quick-action {
  min-height: 30px;
  border-radius: 6px;
  border: 1px solid rgba(180,200,235,0.2);
  background: rgba(255,255,255,0.06);
  color: #e0e7f6;
  font-size: 12px;
  cursor: pointer;
}
.source-toggle {
  min-height: 28px;
  color: #b7c3d9;
  font-size: 11px;
  padding: 4px 8px;
  text-align: left;
}
.source-toggle.active {
  color: #93ccff;
  border-color: rgba(77,166,255,0.45);
  background: rgba(77,166,255,0.16);
}
/* Source health: a source that is broken but still listed used to be
   indistinguishable from one that simply had no events in the window. */
.source-toggle.source-error {
  color: #ffaaaa;
  border-color: rgba(255,95,95,0.55);
  background: rgba(255,60,60,0.14);
}
.source-toggle.source-empty,
.source-toggle.source-stale {
  color: #ffd591;
  border-color: rgba(255,180,60,0.45);
}
.option-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 6px;
}
.layer-toggle {
  width: 100%;
  min-height: 30px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: 6px;
  border: 1px solid rgba(180,200,235,0.18);
  background: rgba(255,255,255,0.05);
  color: #d4def0;
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.layer-status {
  margin-left: auto;
  color: #8f98aa;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
}

/* --- Japan EEW panel (P2PQuake code 556) --- */
.eew-panel {
  position: absolute;
  top: 46px;
  right: 10px;
  z-index: 1002;
  width: min(320px, calc(100vw - 20px));
  max-height: min(46vh, 340px);
  overflow-y: auto;
  border-radius: 10px;
  border: 1px solid rgba(255,140,40,0.45);
  background: rgba(28,18,10,0.96);
  backdrop-filter: blur(10px);
  box-shadow: 0 10px 30px rgba(0,0,0,0.5);
  padding: 10px 12px 11px;
  animation: alertSlideIn 0.3s ease;
}
.eew-panel.shifted { left: 320px; right: 10px; }
.eew-panel.cancelled {
  border-color: rgba(150,150,160,0.35);
  background: rgba(24,24,30,0.94);
}
.eew-head {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 8px;
}
.eew-pulse {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #ff8a2b;
  flex: 0 0 auto;
  animation: eewPulse 1.1s ease-out infinite;
}
.eew-panel.cancelled .eew-pulse {
  background: #7a7a86;
  animation: none;
}
.eew-title {
  color: #ffd9b0;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
  flex: 1 1 auto;
}
.eew-cancelled {
  color: #a9a9b4;
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  padding: 1px 6px;
  border-radius: 3px;
  background: rgba(255,255,255,0.09);
}
.eew-close {
  margin-left: auto;
}
.eew-main {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.eew-intensity {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 0 0 auto;
}
.eew-intensity-label {
  color: #a88;
  font-size: 9.5px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.eew-intensity-value {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 74px;
  padding: 3px 9px;
  border-radius: 6px;
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  background: #444;
}
.eew-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: #b9a99a;
  font-size: 11px;
  min-width: 0;
}
.eew-areas {
  list-style: none;
  margin: 0 0 8px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
  border-top: 1px solid rgba(255,255,255,0.08);
  padding-top: 7px;
}
.eew-area {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
}
.eew-area-name {
  color: #d5cfc6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.eew-area-scale {
  flex: 0 0 auto;
  font-weight: 700;
  font-size: 10.5px;
}
.eew-notice {
  margin: 0;
  color: #8b857d;
  font-size: 9.5px;
  line-height: 1.45;
  border-top: 1px solid rgba(255,255,255,0.07);
  padding-top: 6px;
}
@keyframes eewPulse {
  0% { box-shadow: 0 0 0 0 rgba(255,138,43,0.55); }
  70% { box-shadow: 0 0 0 9px rgba(255,138,43,0); }
  100% { box-shadow: 0 0 0 0 rgba(255,138,43,0); }
}

/* --- P/S wave arrival panel ---
   Turns the app's existing uniform wave speeds (P 6 km/s, S 3.5 km/s) into
   a per-user arrival estimate, gated on explicit location consent. */
.wave-panel {
  position: absolute;
  top: 84px;
  left: 10px;
  z-index: 1001;
  width: min(264px, calc(100vw - 20px));
  border-radius: 10px;
  border: 1px solid rgba(110,220,255,0.35);
  background: rgba(14,22,30,0.95);
  backdrop-filter: blur(10px);
  box-shadow: 0 10px 30px rgba(0,0,0,0.5);
  padding: 10px 12px 11px;
  animation: alertSlideIn 0.3s ease;
}
.wave-panel.shifted { left: 330px; }
.wave-panel.unavailable {
  border-color: rgba(255,140,90,0.35);
  background: rgba(28,20,14,0.94);
}
.wave-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.wave-title {
  color: #9ce2ff;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.wave-distance {
  color: #8fa3b5;
  font-size: 10.5px;
  font-weight: 650;
  flex: 0 0 auto;
}
.wave-note {
  color: #d7e4ee;
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 9px;
}
.wave-bars {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-bottom: 8px;
}
.wave-bar {
  display: grid;
  grid-template-columns: 46px 1fr;
  align-items: center;
  gap: 8px;
}
.wave-bar-label {
  color: #8fa3b5;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.wave-track {
  display: block;
  height: 7px;
  border-radius: 4px;
  background: rgba(255,255,255,0.09);
  overflow: hidden;
}
.wave-fill {
  display: block;
  height: 100%;
  border-radius: 4px;
  transition: width 0.6s linear;
}
.wave-p {
  background: linear-gradient(90deg, #4aa8d8, #6edcff);
  box-shadow: 0 0 8px rgba(110,220,255,0.5);
}
.wave-s {
  background: linear-gradient(90deg, #d8662e, #ff8a2b);
  box-shadow: 0 0 8px rgba(255,138,43,0.5);
}
.layer-toggle.active .layer-status {
  color: #8fe7ff;
}
.layer-toggle.active {
  color: #8fe7ff;
  border-color: rgba(55,212,216,0.42);
  background: rgba(55,212,216,0.11);
}
.toggle-dot {
  width: 18px;
  height: 10px;
  border-radius: 999px;
  background: rgba(255,255,255,0.18);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.08);
  position: relative;
}
.toggle-dot::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #9aa4b6;
  transition: transform 0.16s ease, background 0.16s ease;
}
.layer-toggle.active .toggle-dot::after {
  transform: translateX(8px);
  background: #8ef6ff;
}
.option-stack {
  display: grid;
  grid-template-columns: 1fr;
  gap: 6px;
}
.export-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.replay-hud {
  position: absolute;
  top: 56px;
  left: 56px;
  width: min(500px, calc(100vw - 110px));
  z-index: 1001;
  display: grid;
  gap: 6px;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid rgba(77, 166, 255, 0.36);
  background: rgba(13, 18, 32, 0.96);
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
  transition: left 0.28s ease, top 0.2s ease;
}
.replay-hud.shifted {
  left: 336px;
  width: min(500px, calc(100vw - 384px));
}
.replay-hud.below-alert {
  top: 88px;
}
.replay-hud-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.replay-hud-controls,
.replay-hud-actions {
  display: flex;
  align-items: center;
  gap: 5px;
}
.replay-ctrl-btn {
  min-height: 28px;
  min-width: 30px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: 6px;
  border: 1px solid rgba(180,200,235,0.22);
  background: rgba(255,255,255,0.07);
  color: #e2eaf8;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}
.replay-ctrl-btn.primary {
  background: rgba(77,166,255,0.22);
  border-color: rgba(77,166,255,0.5);
  color: #b8dcff;
}
.replay-ctrl-btn.speed {
  font-variant-numeric: tabular-nums;
  min-width: 36px;
}
.replay-ctrl-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.replay-count {
  color: #a9b9d4;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.replay-close {
  width: 28px;
  height: 28px;
  border: 1px solid rgba(180,200,235,0.18);
  border-radius: 6px;
  background: rgba(255,255,255,0.06);
  color: #cbd5e8;
  cursor: pointer;
}
.replay-slider-row {
  display: flex;
  align-items: center;
}
.replay-slider {
  --slider-track-size: 6px;
  --slider-thumb-size: 16px;
  --slider-track-color: rgba(180, 200, 235, 0.22);
  --slider-fill-color: #4da6ff;
  --slider-thumb-color: #9ee0ff;
  --slider-progress: 0%;
  appearance: none;
  inline-size: 100%;
  block-size: 28px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.replay-slider::-webkit-slider-runnable-track {
  block-size: var(--slider-track-size);
  border-radius: 999px;
  background: linear-gradient(
    to right,
    var(--slider-fill-color) var(--slider-progress),
    var(--slider-track-color) var(--slider-progress)
  );
}
.replay-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  inline-size: var(--slider-thumb-size);
  block-size: var(--slider-thumb-size);
  margin-block-start: calc((var(--slider-track-size) - var(--slider-thumb-size)) / 2);
  border: 2px solid #0b1220;
  border-radius: 50%;
  background: var(--slider-thumb-color);
  box-shadow: 0 0 8px rgba(77,166,255,0.65);
}
.replay-slider::-moz-range-track {
  block-size: var(--slider-track-size);
  border-radius: 999px;
  background: var(--slider-track-color);
}
.replay-slider::-moz-range-progress {
  block-size: var(--slider-track-size);
  border-radius: 999px;
  background: var(--slider-fill-color);
}
.replay-slider::-moz-range-thumb {
  inline-size: var(--slider-thumb-size);
  block-size: var(--slider-thumb-size);
  border: 2px solid #0b1220;
  border-radius: 50%;
  background: var(--slider-thumb-color);
}
.replay-slider:disabled {
  opacity: 0.45;
  cursor: default;
}
.replay-hud-times {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  color: #9aa9c4;
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}
.replay-current-time {
  color: #e4eeff;
  font-size: 11px;
  font-weight: 700;
}
.mini-link {
  border: 0;
  background: transparent;
  color: #8cc6ff;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  padding: 2px 4px;
}
.mini-link:disabled {
  color: #6f7c93;
  cursor: default;
}
.quick-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.quick-actions.four-up {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.quick-action:disabled {
  opacity: 0.45;
  cursor: default;
}
.sidebar-list {
  flex: 1;
  min-height: 180px;   /* the list is the primary content — never squeeze it away */
  overflow-y: auto;
  padding: 6px;
  -webkit-overflow-scrolling: touch;
}
.filters-toggle-arrow { font-size: 10px; color: #77bdff; }
.list-limit-note {
  margin: 2px 2px 8px;
  padding: 7px 9px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-radius: 7px;
  background: rgba(77,166,255,0.09);
  border: 1px solid rgba(77,166,255,0.22);
  color: #b4c8e4;
  font-size: 11px;
  line-height: 1.35;
}
.load-more {
  width: 100%;
  margin: 6px 0 4px;
  min-height: 36px;
  border-radius: 7px;
  border: 1px solid rgba(77,166,255,0.32);
  background: rgba(77,166,255,0.12);
  color: #9fd0ff;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}
.load-more:hover {
  background: rgba(77,166,255,0.2);
  border-color: rgba(77,166,255,0.5);
}
.load-more-remaining {
  color: #9bb0cb;
  font-weight: 500;
}
.load-more.subtle {
  border-color: rgba(180,200,235,0.16);
  background: rgba(255,255,255,0.05);
  color: #b7c3d9;
  font-weight: 500;
}
.event-card {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 3px;
  padding: 8px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}
.event-card:hover {
  background: rgba(255,255,255,0.07);
  border-color: rgba(180,200,235,0.18);
}
.event-card.selected {
  background: rgba(77, 166, 255, 0.16);
  border-color: rgba(119, 189, 255, 0.6);
  box-shadow: inset 0 0 0 1px rgba(119, 189, 255, 0.25);
}
.event-card.significant { border-left: 3px solid #ff8800; padding-left: 6px; }
.event-card.major { border-left: 3px solid #ff2222; padding-left: 6px; }
.mag-badge {
  min-width: 42px;
  height: 42px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 14.5px;
  font-weight: 850;
  font-variant-numeric: tabular-nums;
  box-shadow: inset 0 -2px 0 rgba(0,0,0,0.18);
}
.event-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.event-place-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-bottom: 3px;
}
.event-place-text {
  flex: 1;
  min-width: 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 12.5px;
  font-weight: 560;
  line-height: 1.3;
  color: #edf2ff;
  overflow-wrap: break-word;
}
.meta-depth {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.depth-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 auto;
}
/* Cross-verification badge: dedupeEvents already merges a single physical
   earthquake reported by several independent catalogs into one event with a
   source label like "USGS + EMSC". Surfacing that count is the signal that
   matters most for trusting a report. */
.event-source {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.event-source.multi {
  color: #84e0a8;
  font-weight: 650;
}
.confirm-badge {
  display: inline-flex;
  align-items: center;
  min-width: 16px;
  height: 15px;
  padding: 0 4px;
  border-radius: 3px;
  background: rgba(80,220,140,0.18);
  color: #8be8b0;
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.02em;
}
.confirm-badge.inline {
  margin-left: 4px;
  height: 16px;
  font-size: 10px;
  vertical-align: 1px;
}
.event-flag {
  flex: 0 0 auto;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(120,180,255,0.18);
  color: #a8d0ff;
  font-size: 9.5px;
  font-weight: 750;
  white-space: nowrap;
}
.event-flag.danger {
  background: rgba(255,90,90,0.22);
  color: #ffaaaa;
}
.event-meta {
  display: flex;
  gap: 7px;
  flex-wrap: wrap;
  color: #a4b3cc;
  font-size: 11px;
}
.event-mmi { font-weight: 650; }
.empty-state {
  padding: 36px 16px;
  display: grid;
  justify-items: center;
  gap: 8px;
  color: #b4c2d9;
  text-align: center;
}
.empty-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: #eef3ff;
}
.empty-desc {
  margin: 0;
  font-size: 12px;
  color: #a4b3cc;
  line-height: 1.45;
}
.empty-reset-btn {
  margin-top: 4px;
  min-height: 34px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid rgba(77,166,255,0.45);
  background: rgba(77,166,255,0.16);
  color: #b0d9ff;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}
.map-container {
  flex: 1;
  height: 100%;
  z-index: 1;
  touch-action: none;
  /* Dark gradient placeholder while Esri tiles stream in, so the first
     paint reads as a map loading rather than a blank void. */
  background: linear-gradient(160deg, #12182a 0%, #1a2436 55%, #0e1420 100%);
}
.detail-panel {
  position: absolute;
  bottom: 24px;
  left: 56px;
  z-index: 1000;
  width: min(352px, calc(100vw - 72px));
  max-height: calc(100dvh - 130px);
  overflow-y: auto;
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid rgba(180,200,235,0.2);
  background: rgba(13, 17, 30, 0.96);
  box-shadow: 0 16px 42px rgba(0, 0, 0, 0.52);
  backdrop-filter: blur(14px);
  transition: left 0.28s ease;
}
.detail-panel.shifted { left: 338px; }
.detail-header-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding-right: 34px;
  margin-bottom: 8px;
}
.detail-mag-pill {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 2px 10px;
  border-radius: 6px;
  font-size: 17px;
  font-weight: 850;
  font-variant-numeric: tabular-nums;
}
.detail-depth-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 24px;
  padding: 2px 8px;
  border-radius: 5px;
  background: rgba(255,255,255,0.08);
  border: 1px solid rgba(180,200,235,0.14);
  color: #d6e0f3;
  font-size: 11px;
  font-weight: 600;
}
.detail-alert-pill {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 2px 8px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 750;
  text-transform: uppercase;
}
.detail-alert-pill.danger {
  background: rgba(255, 80, 80, 0.22);
  border: 1px solid rgba(255, 95, 95, 0.45);
  color: #ffb2b2;
}
.detail-alert-pill.warn,
.detail-alert-pill.pager-yellow {
  background: rgba(255, 200, 40, 0.18);
  color: #ffe28a;
}
.detail-alert-pill.pager-orange {
  background: rgba(255, 130, 30, 0.22);
  color: #ffc28a;
}
.detail-alert-pill.pager-red {
  background: rgba(255, 70, 70, 0.24);
  color: #ffaaaa;
}
.detail-alert-pill.pager-green {
  background: rgba(80, 210, 130, 0.16);
  color: #8be8b0;
}
.detail-coords-val {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}
.copy-coords-btn {
  min-height: 22px;
  padding: 0 7px;
  border-radius: 4px;
  border: 1px solid rgba(180,200,235,0.24);
  background: rgba(255,255,255,0.08);
  color: #a9d2ff;
  font-size: 10.5px;
  font-weight: 650;
  cursor: pointer;
}
.copy-coords-btn:hover { background: rgba(77,166,255,0.2); }
.shakemap-panel {
  position: absolute;
  right: 18px;
  bottom: 198px;
  z-index: 1000;
  width: min(360px, calc(100vw - 76px));
  max-height: 42vh;
  overflow: auto;
  padding: 14px;
  border-radius: 8px;
  border: 1px solid rgba(255,255,255,0.1);
  background: rgba(15,18,31,0.96);
  backdrop-filter: blur(14px);
}
.shakemap-title {
  padding-right: 28px;
  color: #eef3ff;
  font-size: 14px;
  font-weight: 800;
}
.shakemap-subtitle {
  margin: 3px 28px 10px 0;
  color: #8f98aa;
  font-size: 11px;
  line-height: 1.35;
}
.shakemap-state {
  padding: 18px 4px;
  color: #9da8bd;
  font-size: 12px;
}
.shakemap-image {
  display: block;
  width: 100%;
  border-radius: 6px;
  border: 1px solid rgba(255,255,255,0.08);
}
.shakemap-links {
  margin-top: 8px;
  font-size: 12px;
}
.shakemap-links a {
  color: #77bdff;
}
.broadcast-panel {
  position: absolute;
  left: 58px;
  right: 18px;
  bottom: 26px;
  z-index: 1002;
  min-height: 118px;
  display: grid;
  grid-template-rows: auto 1fr;
  gap: 10px;
  padding: 14px 50px 14px 14px;
  border-radius: 8px;
  border: 1px solid rgba(255, 136, 0, 0.5);
  background:
    linear-gradient(90deg, rgba(72, 24, 5, 0.98), rgba(23, 26, 42, 0.97) 42%, rgba(15, 18, 31, 0.94)),
    rgba(15,18,31,0.96);
  box-shadow: 0 18px 46px rgba(0,0,0,0.52), inset 5px 0 0 rgba(255,136,0,0.94);
  backdrop-filter: blur(16px);
  animation: broadcastIn 0.28s ease;
}
.broadcast-panel.shifted {
  left: 340px;
}
.broadcast-kicker {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  width: fit-content;
  padding: 3px 8px;
  border-radius: 5px;
  background: rgba(255,136,0,0.2);
  color: #ffe0b0;
  font-size: 11px;
  font-weight: 850;
  letter-spacing: 0;
  text-transform: uppercase;
}
.broadcast-live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ff9b22;
  box-shadow: 0 0 12px rgba(255,136,0,0.85);
  animation: livePulse 1s ease-in-out infinite;
}
.broadcast-main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.broadcast-mag-stack,
.broadcast-intensity {
  flex: 0 0 auto;
  min-width: 92px;
  display: grid;
  gap: 4px;
  align-content: center;
  justify-items: center;
  padding: 9px 10px;
  border-radius: 7px;
  border: 1px solid rgba(255,255,255,0.1);
  background: rgba(255,255,255,0.08);
}
.broadcast-mag-label {
  color: #aeb8ca;
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
}
.broadcast-mag {
  font-size: 42px;
  line-height: 0.95;
  font-weight: 900;
  text-shadow: 0 2px 16px rgba(0,0,0,0.5);
}
.broadcast-intensity {
  min-width: 78px;
}
.broadcast-intensity-value {
  min-width: 44px;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  color: #111827;
  font-size: 30px;
  font-weight: 900;
  box-shadow: inset 0 -3px 0 rgba(0,0,0,0.16);
}
.broadcast-info {
  min-width: 0;
}
.broadcast-place {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #fff;
  font-size: 19px;
  font-weight: 820;
}
.broadcast-message {
  margin-top: 5px;
  color: #ffe0b0;
  font-size: 13px;
  line-height: 1.35;
}
.broadcast-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 5px;
  color: #c7cfdf;
  font-size: 12px;
}
.broadcast-meta span {
  padding: 2px 7px;
  border-radius: 5px;
  background: rgba(255,255,255,0.08);
}
.broadcast-close {
  position: absolute;
  top: 9px;
  right: 10px;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 6px;
  background: rgba(255,255,255,0.08);
  color: #e7edf8;
  cursor: pointer;
}
@keyframes broadcastIn {
  from { transform: translateY(18px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
@keyframes livePulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.45); opacity: 0.68; }
}
.detail-close {
  position: absolute;
  top: 8px;
  right: 10px;
  width: 32px;
  height: 32px;
  border: 1px solid rgba(180,200,235,0.14);
  border-radius: 6px;
  background: rgba(255,255,255,0.05);
  color: #c7d2e6;
  cursor: pointer;
}
.detail-close:hover { background: rgba(255,255,255,0.12); }
.detail-place {
  margin: 0 0 11px;
  font-size: 15px;
  font-weight: 680;
  line-height: 1.35;
  color: #f3f7ff;
  overflow-wrap: break-word;
}
.detail-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.detail-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.detail-action-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 11px;
}
.detail-action {
  flex: 1 1 92px;
  min-height: 32px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  border: 1px solid rgba(77,166,255,0.34);
  background: rgba(77,166,255,0.12);
  color: #aad6ff;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.detail-action:hover { background: rgba(77,166,255,0.22); }
.detail-label {
  color: #a4b3cc;
  font-size: 11px;
  flex: 0 0 auto;
}
.detail-value {
  color: #edf2ff;
  font-size: 12px;
  font-weight: 550;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.nowrap { white-space: nowrap; }
.danger { color: #ff6b6b; }
.legend-panel {
  position: absolute;
  right: 58px;
  bottom: 30px;
  z-index: 1000;
  display: flex;
  gap: 14px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(180,200,235,0.16);
  background: rgba(13,17,30,0.93);
  backdrop-filter: blur(10px);
  font-size: 11px;
}
.legend-section {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.legend-title {
  margin-bottom: 3px;
  color: #e4ebf8;
  font-size: 11px;
  font-weight: 700;
}
.legend-grid {
  display: grid;
  grid-template-columns: repeat(2, auto);
  gap: 3px 10px;
}
.legend-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}
.legend-dot.depth-ring {
  background: rgba(255,255,255,0.04);
  border: 2px solid currentColor;
}
.legend-label {
  color: #b4c2d9;
  font-size: 10.5px;
  white-space: nowrap;
}
.leaflet-marker-pane .marker-new {
  animation: markerGlow 1.5s ease-in-out infinite;
}
.seismic-wave {
  filter: drop-shadow(0 0 8px currentColor);
}
.quake-wave-icon {
  pointer-events: none;
}
.quake-wave-ring,
.quake-wave-core {
  position: absolute;
  left: 50%;
  top: 50%;
  border-radius: 50%;
  transform: translate(-50%, -50%);
}
.quake-wave-ring {
  width: 36px;
  height: 36px;
  border: 4px solid rgba(255, 136, 0, 0.88);
  box-shadow: 0 0 20px rgba(255, 136, 0, 0.48);
  animation: quakeWave 3.2s ease-out infinite;
}
.quake-wave-ring.ring-two {
  animation-delay: 0.72s;
  border-color: rgba(255, 194, 61, 0.72);
}
.quake-wave-ring.ring-three {
  animation-delay: 1.44s;
  border-color: rgba(255, 68, 68, 0.68);
}
.quake-wave-core {
  width: 22px;
  height: 22px;
  border: 3px solid #fff6d8;
  background: #ff3b2f;
  box-shadow: 0 0 18px rgba(255, 59, 47, 0.95), 0 0 34px rgba(255, 136, 0, 0.65);
  animation: epicenterPulse 0.82s ease-in-out infinite;
}
@keyframes markerGlow {
  0%, 100% { filter: drop-shadow(0 0 4px #ffcc00); }
  50% { filter: drop-shadow(0 0 12px #ff6600); }
}
@keyframes quakeWave {
  0% {
    opacity: 0.95;
    transform: translate(-50%, -50%) scale(0.18);
  }
  72% {
    opacity: 0.42;
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(6.8);
  }
}
@keyframes epicenterPulse {
  0%, 100% { transform: translate(-50%, -50%) scale(0.92); }
  50% { transform: translate(-50%, -50%) scale(1.18); }
}
.leaflet-popup-content-wrapper {
  background: #1e1e36 !important;
  color: #e0e0e0 !important;
  border-radius: 10px !important;
  border: 1px solid rgba(255,255,255,0.1);
}
.leaflet-popup-tip { background: #1e1e36 !important; }
.leaflet-popup-close-button { color: #aaa !important; }
.leaflet-control-zoom a {
  background: #1e1e36 !important;
  color: #e0e0e0 !important;
  border-color: rgba(255,255,255,0.1) !important;
}
.leaflet-bottom.leaflet-right .leaflet-control-zoom {
  margin-right: 10px !important;
  margin-bottom: 126px !important;
}
.leaflet-control-attribution {
  background: rgba(13,17,30,0.88) !important;
  color: #a4b3cc !important;
  font-size: 10px !important;
}
.leaflet-control-attribution a { color: #9ecbff !important; }
.leaflet-tooltip {
  background: rgba(15,20,34,0.95) !important;
  color: #eef3ff !important;
  border: 1px solid rgba(180,200,235,0.22) !important;
  border-radius: 6px !important;
  font-size: 12px !important;
  padding: 4px 8px !important;
}
.sidebar-backdrop {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 1001;
  background: rgba(5, 8, 16, 0.72);
  backdrop-filter: blur(3px);
}

@media (max-width: 767px) {
  .stats-bar {
    min-height: 50px;
    padding: 5px 8px;
    gap: 6px;
    flex-wrap: nowrap;
  }
  .hamburger {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    min-width: 44px;
  }
  .stats-title {
    font-size: 14px;
    gap: 5px;
  }
  .brand-mark {
    width: 12px;
    height: 12px;
  }
  .stats-info {
    flex: 1;
    overflow: hidden;
    gap: 4px;
  }
  .stat-badge {
    min-height: 22px;
    padding: 2px 6px;
    border-radius: 5px;
    font-size: 11px;
  }
  .stat-label { display: none; }
  .stat-count .stat-label {
    display: inline;
    font-size: 9px;
  }
  .stat-badge.stat-m5,
  .stat-badge.stat-m7,
  .stat-badge.stat-window,
  .stat-badge.stat-time,
  .stat-badge.stat-source,
  .stat-badge.stat-jma {
    display: none;
  }
  .back-link {
    font-size: 12px;
    padding: 10px 2px;
  }
  .sidebar {
    top: 0;
    bottom: 0;
    width: min(86vw, 340px);
    z-index: 1002;
    transform: translateX(-100%);
    border-radius: 0 12px 12px 0;
    background: rgba(13, 17, 30, 0.985);
    box-shadow: 4px 0 28px rgba(0,0,0,0.65);
  }
  .sidebar.mobile-open {
    transform: translateX(0);
    opacity: 1;
  }
  .sidebar.mobile-hidden {
    transform: translateX(-100%);
    visibility: hidden;
    pointer-events: none;
  }
  .sidebar.collapsed { width: 0; }
  .sidebar-backdrop {
    display: block;
    inset: 0;
    z-index: 1001;
  }
  .sidebar-header {
    min-height: 58px;
    padding: 10px 10px 10px 12px;
  }
  .sidebar-toolbar { padding: 8px 10px; }
  .search-input { min-height: 40px; font-size: 13px; }
  .toolbar-btn, .sort-btn { min-height: 36px; }
  .sidebar-filters {
    max-height: 46dvh;
    overflow-y: auto;
    overscroll-behavior: contain;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    padding: 10px;
    gap: 10px;
  }
  .toggle-btn {
    width: 44px;
    height: 44px;
  }
  .filter-select {
    min-height: 40px;
    font-size: 13px;
  }
  .source-toggles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .source-toggle {
    min-height: 44px;
    padding: 4px 6px;
    font-size: 11px;
    text-align: center;
  }
  .layer-toggle {
    min-height: 38px;
    font-size: 11.5px;
  }
  .quick-action {
    min-height: 40px;
    font-size: 12px;
  }
  .event-card {
    min-height: 58px;
    padding: 9px 8px;
  }
  .mag-badge {
    min-width: 42px;
    height: 42px;
  }
  .replay-hud {
    top: 56px;
    left: 8px;
    right: 68px;
    width: auto;
    padding: 8px 10px;
  }
  .replay-hud.shifted {
    left: 8px;
    width: auto;
  }
  .replay-hud.below-alert { top: 88px; }
  .replay-ctrl-btn { min-height: 36px; min-width: 36px; }
  .replay-close { width: 36px; height: 36px; }
  .replay-slider { block-size: 38px; }
  .strong-motion-panel.mobile {
    top: 56px;
    right: 8px;
    width: min(46vw, 184px);
  }
  .strong-motion-head {
    min-height: 34px;
    padding: 6px 7px;
  }
  .strong-motion-title { font-size: 10px; }
  .strong-motion-time { font-size: 9px; }
  .strong-motion-close { width: 36px; height: 36px; }
  .strong-motion-frame { min-height: 108px; }
  .alert-bar {
    top: 50px;
    left: 0;
    z-index: 997;
    padding: 4px 8px;
    gap: 8px;
  }
  .alert-bar.shifted { left: 0; }
  .alert-item { font-size: 11px; }
  .detail-panel {
    left: 8px;
    right: 8px;
    bottom: max(22px, calc(env(safe-area-inset-bottom) + 18px));
    z-index: 1002;
    width: auto;
    max-width: none;
    max-height: 46dvh;
    overflow: auto;
    border-radius: 10px;
  }
  .detail-panel.shifted { left: 8px; }
  .detail-open .reset-btn {
    opacity: 0;
    pointer-events: none;
  }
  .copy-coords-btn {
    position: relative;
    min-height: 30px;
    min-width: 48px;
    padding: 0 9px;
    font-size: 11px;
  }
  .copy-coords-btn::after {
    content: '';
    position: absolute;
    inset: -7px -4px;
  }
  .detail-close {
    width: 44px;
    height: 44px;
    top: 4px;
    right: 4px;
  }
  .detail-action { min-height: 40px; }
  .broadcast-panel,
  .broadcast-panel.shifted {
    left: 8px;
    right: 8px;
    bottom: calc(max(10px, env(safe-area-inset-bottom)) + 6px);
    min-height: 116px;
    max-height: calc(100dvh - 24px);
    overflow: hidden;
    padding: 10px 48px 10px 10px;
  }
  .broadcast-close { width: 40px; height: 40px; }
  .broadcast-main { gap: 9px; }
  .broadcast-mag-stack,
  .broadcast-intensity {
    min-width: 58px;
    padding: 7px 6px;
  }
  .broadcast-mag-label { font-size: 9px; }
  .broadcast-mag { font-size: 30px; }
  .broadcast-intensity { min-width: 52px; }
  .broadcast-intensity-value {
    min-width: 34px;
    min-height: 34px;
    font-size: 22px;
  }
  .broadcast-place { font-size: 15px; }
  .broadcast-message { font-size: 11px; }
  .broadcast-meta { gap: 5px; font-size: 10px; }
  .shakemap-panel {
    left: 8px;
    right: 8px;
    bottom: calc(46dvh + 16px);
    width: auto;
    max-height: 36dvh;
  }
  .legend-panel {
    top: 56px;
    right: 8px;
    bottom: auto;
    left: auto;
    flex-direction: column;
    gap: 0;
    padding: 0;
    border-radius: 8px;
    font-size: 10px;
  }
  .legend-panel.open {
    right: 8px;
    max-width: calc(100vw - 16px);
    flex-direction: row;
    flex-wrap: wrap;
    gap: 10px;
    padding: 8px 10px;
  }
  .legend-toggle {
    min-width: 54px;
    min-height: 44px;
    padding: 0 10px;
    gap: 5px;
    border: 1px solid rgba(180,200,235,0.22);
    border-radius: 8px;
    background: rgba(13,17,30,0.94);
    color: #e2eaf8;
    font-size: 11px;
    font-weight: 650;
    cursor: pointer;
  }
  .legend-panel.open .legend-toggle {
    align-self: flex-end;
    min-width: 44px;
    padding: 0;
  }
  .legend-title { margin-bottom: 2px; font-size: 10px; }
  .legend-dot { width: 8px; height: 8px; }
  .legend-label { font-size: 9.5px; }
  .reset-btn {
    width: 44px;
    height: 44px;
    right: 8px;
    bottom: 42px;
  }
  .leaflet-control-zoom { display: none !important; }
  .leaflet-control-attribution {
    max-width: calc(100vw - 16px);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .leaflet-tooltip {
    font-size: 11px !important;
    padding: 3px 6px !important;
  }
  .mini-link {
    display: inline-flex;
    align-items: center;
    min-height: 36px;
    min-width: 44px;
    padding: 0 8px;
    font-size: 11px;
  }
  /* Leaflet attribution links are 12px tall and legally required. Keep the
     visual identical but pad the hit area so a thumb can actually land on
     them (pseudo-element extends the clickable box without moving layout). */
  .leaflet-control-attribution a { position: relative; }
  .leaflet-control-attribution a::after {
    content: '';
    position: absolute;
    inset: -12px -8px;
  }
}

/* Keyboard focus visibility: dark theme hides default outlines, so give
   every interactive element a clearly visible focus ring on :focus-visible
   (mouse clicks do not trigger it). */
:focus-visible {
  outline: 2px solid #77bdff;
  outline-offset: 2px;
  border-radius: 4px;
}
.leaflet-container a:focus-visible {
  outline-color: #ffcc00;
}

/* Respect the OS 'reduce motion' setting: drop decorative animation and
   long eased transitions while keeping the UI fully functional. */
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
  .quake-wave-icon { display: none; }
  .eew-pulse { animation: none; }
}

@media (min-width: 768px) and (max-width: 1024px) {
  .sidebar { width: 284px; }
  .alert-bar.shifted { left: 284px; }
  .detail-panel.shifted { left: 298px; }
  .replay-hud.shifted {
    left: 294px;
    width: min(460px, calc(100vw - 308px));
  }
  .stat-badge.stat-time { display: none; }
  .stat-badge.stat-source {
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
.source-toggle small { display: block; margin-top: 2px; font-size: 10.5px; }

@media (max-width: 1320px) {
  .stat-badge.stat-source { display: none; }
}
@media (max-width: 1080px) {
  .stat-badge.stat-time, .stat-badge.stat-jma { display: none; }
}
@media (max-width: 840px) {
  .stat-badge.stat-window { display: none; }
}
@media (max-width: 420px) {
  .brand-mark { display: none; }
  .stat-badge { padding-inline: 5px; }
  .stats-title { font-size: 13.5px; }
  .source-toggles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .source-toggle { padding: 4px 8px; }
}
@media (max-width: 380px) {
  .stat-count .stat-label { display: none; }
}
</style>
