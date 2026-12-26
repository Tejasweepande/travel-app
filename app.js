/**
 * TravelPins — Personal Travel Log & Curated Recommendations
 * Frontend Controller & Storage Layer
 */

// Local Storage Key (v1 with new product branding)
const STORAGE_KEY = 'travelpins_places_v1';

// Supabase Cloud Sync & Multi-User Template Auth Config (Public Publishable Key — safe for frontend with RLS enabled)
const SUPABASE_URL = 'https://nooosrtqcjfetdfxgmtc.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_-eteEDm13J7cHW7RTkbvMA_7zrAr_d1';
const DEFAULT_PROFILE_USERNAME = 'tejaswee';
const OWNER_EMAIL = 'ptejaswee99@gmail.com';
let supabaseClient = null;
let supabaseRealtimeChannel = null;
let currentAuthUser = null;
let myProfile = null;      // Signed-in user's profile row { user_id, username, display_name }
let viewedProfile = null;  // Profile currently being viewed (from ?u=..., defaults to 'tejaswee')

function getRequestedUsername() {
  try {
    const params = new URLSearchParams(window.location.search);
    const u = (params.get('u') || '').trim().toLowerCase();
    return /^[a-z0-9][a-z0-9_-]{1,31}$/.test(u) ? u : DEFAULT_PROFILE_USERNAME;
  } catch {
    return DEFAULT_PROFILE_USERNAME;
  }
}

function updateHeroLabel() {
  const heroLabel = document.getElementById('heroCollectionLabel');
  if (!heroLabel) return;
  const name = viewedProfile && viewedProfile.display_name ? viewedProfile.display_name : 'Tejaswee';
  heroLabel.textContent = `${name}'s curated travel collection`;
}

// Category Definitions & Aesthetics (Matching reference mockup style)
const CATEGORIES = {
  food: { label: 'Food place', emoji: '🍽️', icon: 'utensils', color: '#e76249', bgLight: '#fef1ee', textDark: '#c24128' },
  homestay: { label: 'Homestay', emoji: '🏡', icon: 'home', color: '#1b7c72', bgLight: '#e8f8f5', textDark: '#0e5c63' },
  hotel: { label: 'Hotel', emoji: '🏨', icon: 'building', color: '#4a72ec', bgLight: '#eef2ff', textDark: '#284ec4' },
  culture: { label: 'Culture', emoji: '🏛️', icon: 'landmark', color: '#7c3aed', bgLight: '#f5f3ff', textDark: '#6d28d9' },
  gem: { label: 'Hidden gem', emoji: '💎', icon: 'sparkles', color: '#d97706', bgLight: '#fef3c7', textDark: '#b45309' },
  transport: { label: 'Transportation', emoji: '🚆', icon: 'bus', color: '#0284c7', bgLight: '#f0f9ff', textDark: '#0369a1' }
};

// Ratings Definitions & 5-Star mappings
const RATINGS = {
  must_visit: { label: 'Highly recommended', badgeClass: 'bg-emerald-50 text-teal-800 border-teal-200', icon: '★', stars: 5 },
  loved: { label: 'Loved it', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200', icon: '★', stars: 4 },
  solid: { label: 'Solid choice', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200', icon: '★', stars: 3 },
  decent: { label: 'Decent', badgeClass: 'bg-stone-50 text-stone-600 border-stone-200', icon: '★', stars: 2 }
};

const STAR_DESCRIPTIONS = {
  1: '1 star — Fair / okay',
  2: '2 stars — Decent',
  3: '3 stars — Solid & good value',
  4: '4 stars — Loved it',
  5: '5 stars — Highly recommended'
};

const STAR_RATING_KEYS = {
  1: 'decent',
  2: 'decent',
  3: 'solid',
  4: 'loved',
  5: 'must_visit'
};

function getPlaceStars(place) {
  if (place.visited === false) {
    return null;
  }
  if (typeof place.stars === 'number' && place.stars >= 1 && place.stars <= 5) {
    return place.stars;
  }
  if (place.rating === 'must_visit') return 5;
  if (place.rating === 'loved') return 4;
  if (place.rating === 'solid') return 3;
  if (place.rating === 'decent') return 2;
  return 5;
}

function formatVisitDate(dateStr) {
  if (!dateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const parts = dateStr.split('-');
    const year = parts[0];
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const m = months[month - 1] || parts[1];
    return `${m} ${day}, ${year}`;
  }
  return dateStr;
}

// Category normalization helper
function normalizeCategory(cat) {
  if (cat === 'restaurant' || cat === 'cafe' || cat === 'bar') return 'food';
  if (cat === 'sight') return 'culture';
  return CATEGORIES[cat] ? cat : 'food';
}

// Default high-quality seed places covering all cities & categories
const SEED_PLACES = [
  // --- GOKARNA (Karnataka, India) ---
  {
    id: 'gokarna-hope-villa',
    name: 'Hope Villa',
    city: 'Gokarna',
    country: 'India',
    category: 'homestay',
    visited: true,
    rating: 'must_visit',
    stars: 5,
    visitDate: '2024-10-15',
    address: 'North of main beach',
    lat: 14.5553,
    lng: 74.3133,
    mapUrl: 'https://maps.app.goo.gl/aXATB8iLexA5yGek7',
    photoUrl: 'https://lh3.googleusercontent.com/grass-cs/AABkmLe2xjKPNjCqqWpf7XCNji8R2fVSkAC8uyOpqKNxHGr2qRQNBkjB1re6lEAxKm81gqEaYcEh3MkppjKDIZQymL2I3owTNICepQAwKmDLpjVF9TBuXzBoM38UGGlmsCW3XD7qrOVf=w800-h600-k-no',
    notes: 'Stayed here! Great host Harish (contact: 9663026237). Clean, comfortable, and peaceful location on Om Beach road.',
    createdAt: 1729000000000
  },
  {
    id: 'gokarna-om-coast-stay',
    name: 'Om Coast Stay',
    city: 'Gokarna',
    country: 'India',
    category: 'homestay',
    visited: false,
    rating: '',
    stars: null,
    visitDate: '',
    address: 'North of main beach',
    lat: 14.5552,
    lng: 74.3134,
    mapUrl: 'https://maps.app.goo.gl/sh2WvCwVAP5RMfNX8',
    photoUrl: 'https://lh3.googleusercontent.com/grass-cs/AABkmLfOLXKhz3rk51AN8rI1kM68jhj1fIAJbOT5U8_08ddWsHwNW2XSAJ6lQMATkpEVrXxbZtXBVQrji7-9UkSQy08DasPncWQnLUmtXHyjZJha3KfFyillP5JcZMZpO_DNwDzUa90Pp7EMl1NX=w800-h600-k-no',
    notes: 'Saw on the way, located right in front of Hope Villa. Contact: 7829729017 / 6364671407. Great spot for easy beach access.',
    createdAt: 1729000100000
  },
  {
    id: 'gokarna-sunnys-serenity',
    name: "Sunny's Serenity",
    city: 'Gokarna',
    country: 'India',
    category: 'homestay',
    visited: false,
    rating: '',
    stars: null,
    visitDate: '',
    address: 'North of main beach',
    lat: 14.5312,
    lng: 74.3168,
    mapUrl: 'https://maps.google.com/?q=Sunnys+Serenity+Gokarna',
    photoUrl: '',
    notes: 'Saw on the way while exploring Gokarna. Peaceful property surrounded by lush greenery near Kudle Beach road.',
    createdAt: 1729000200000
  },
  {
    id: 'gokarna-eco-stay',
    name: 'Eco Stay',
    city: 'Gokarna',
    country: 'India',
    category: 'homestay',
    visited: false,
    rating: '',
    stars: null,
    visitDate: '',
    address: 'North of main beach',
    lat: 14.5235,
    lng: 74.3210,
    mapUrl: 'https://maps.google.com/?q=Eco+Stay+Gokarna',
    photoUrl: '',
    notes: 'Saw on the way while walking the trail in Gokarna. Rustic, eco-friendly nature retreat surrounded by greenery.',
    createdAt: 1729000300000
  },
  {
    id: 'gokarna-hotel-godavari',
    name: 'Hotel Godavari',
    city: 'Gokarna',
    country: 'India',
    category: 'hotel',
    visited: false,
    rating: '',
    stars: null,
    visitDate: '',
    address: 'North of main beach',
    lat: 14.5493,
    lng: 74.3251,
    mapUrl: 'https://maps.app.goo.gl/KSDNwcHAWSDGvGuz6',
    photoUrl: 'https://lh3.googleusercontent.com/grass-cs/AABkmLeTS3Pj_ktViIywu2bmUSjpfrCRdIqMosnY-U4a5zyzF9tTLFlWEq2BRF4HpuvR494KwmdvEYjeHOQ8Scx_8EQEiyrZp8LByjMCNSGKMrRIS7gDVkWrQHp2Wfb1lKXZ9gqt0G5XtOdS0K3t=w800-h600-k-no',
    notes: 'Saw on the way in Gokarna town. Traditional accommodation and dining option near the main market hub.',
    createdAt: 1729000400000
  },
  {
    id: 'gokarna-sunset-cafe-stay',
    name: 'Sunset Cafe & Stay',
    city: 'Gokarna',
    country: 'India',
    category: 'food',
    visited: false,
    rating: '',
    stars: null,
    visitDate: '',
    address: 'North of main beach',
    lat: 14.5558,
    lng: 74.3097,
    mapUrl: 'https://maps.app.goo.gl/VkKyQYtBmqseUymBA',
    photoUrl: 'https://lh3.googleusercontent.com/gps-proxy/ALd4DhEDmYJjYI67KoP4RZ0QmflJiUaEwqXWod6z-n_s4wpho7OH5T-LUySIwzAjUnOo2_38x3U89ojQovvuSHA5ZxkgOfMEQ1QQQIlxfOgNMz6LmOBkN5rjW-QQ8RkD-1bN95Jv7Q44hgEEqHbiPZ2HCLhMlxnz7UiZs_IgoEutl6Bd8alfB9b0CYZmSw=w800-h600-k-no',
    notes: 'Saw on the way along the cliffside beach trail. Stunning vantage point directly overlooking the Arabian Sea for sunset.',
    createdAt: 1729000500000
  },
  {
    id: 'gokarna-ciesta-beach-stay',
    name: 'Ciesta Beach Stay',
    city: 'Gokarna',
    country: 'India',
    category: 'homestay',
    visited: false,
    rating: '',
    stars: null,
    visitDate: '',
    address: 'North of main beach',
    lat: 14.5380,
    lng: 74.3150,
    mapUrl: 'https://maps.google.com/?q=Ciesta+Beach+Stay+Gokarna',
    photoUrl: '',
    notes: 'Saw on the way right near the beach shore. Beachside shacks and cottages right by the sea breeze.',
    createdAt: 1729000600000
  },
  {
    id: 'gokarna-street-cafe-stay',
    name: 'Street Cafe & Stay (Bengali Uncle)',
    city: 'Gokarna',
    country: 'India',
    category: 'food',
    visited: false,
    rating: '',
    stars: null,
    visitDate: '',
    address: 'North of main beach',
    lat: 14.5571,
    lng: 74.3137,
    mapUrl: 'https://maps.app.goo.gl/8vRWSsUsjhQNn1LV7',
    photoUrl: 'https://lh3.googleusercontent.com/gps-cs-s/ANWiy9SFPkwo4SJunpNsSOco--iUcySMuTRVWhnLc5OzgBus6-r0EXXEmE8RpQiSiC4ecZZBwjrF6j5FGgQlSyQjWz7UWtfWKY0JeK8oZmrdr3hz_b0P43_-V8JJvsflKUyIsURuEyD1tCz6RA_r=w800-h600-k-no',
    notes: 'Saw on the way. Run by a friendly Bengali uncle (contact: 8618495458). Cozy cafe vibe with stay options.',
    createdAt: 1729000700000
  }
];
// App State
const urlParams = new URLSearchParams(window.location.search);
const isGuestView = urlParams.get('view') === 'guest' || 
                    urlParams.get('mode') === 'view' || 
                    urlParams.get('shared') === 'true' || 
                    urlParams.get('readonly') === 'true';

const state = {
  places: [],
  selectedCity: 'all',
  selectedCategory: 'all',
  mustVisitsOnly: false,
  onlyVisited: false,
  searchQuery: '',
  sortBy: 'recent',
  viewMode: (typeof window !== 'undefined' && window.innerWidth <= 768) ? 'grid' : 'split', // 'split', 'grid', 'map'
  isReadOnly: true, // Default to view-only until owner Google account is verified
  isForcedViewOnly: isGuestView,
  justAddedPlaceId: null
};

// Apply owner vs view-only UI across desktop & mobile (multi-user aware)
function applyAccessModeUI() {
  const isOwnerOfViewedList = !state.isForcedViewOnly && Boolean(
    currentAuthUser &&
    viewedProfile &&
    viewedProfile.user_id &&
    currentAuthUser.id === viewedProfile.user_id
  );
  // Fallback for legacy single-owner check before viewedProfile finishes loading
  const isLegacyOwner = !state.isForcedViewOnly && !viewedProfile && Boolean(
    currentAuthUser &&
    currentAuthUser.email &&
    currentAuthUser.email.toLowerCase() === OWNER_EMAIL.toLowerCase()
  );
  const isOwner = isOwnerOfViewedList || isLegacyOwner;
  state.isReadOnly = !isOwner;

  document.body.classList.toggle('view-only-mode', state.isReadOnly);
  document.body.classList.toggle('is-signed-out', !currentAuthUser);

  const addBtn = document.getElementById('openAddPlaceModalBtn');
  if (addBtn) addBtn.style.display = state.isReadOnly ? 'none' : '';

  const emptyAddBtn = document.getElementById('emptyAddPlaceBtn');
  if (emptyAddBtn) emptyAddBtn.style.display = state.isReadOnly ? 'none' : '';

  const viewerBadge = document.getElementById('viewerBadge');
  if (viewerBadge) {
    viewerBadge.classList.add('hidden');
    viewerBadge.style.display = 'none';
  }

  const authBtn = document.getElementById('authAccountBtn');
  const authLabel = document.getElementById('authBtnLabel');
  const authDot = document.getElementById('authStatusDot');
  if (authBtn) {
    authBtn.classList.toggle('is-owner', isOwner);
    if (isOwner) {
      if (authLabel) authLabel.textContent = (myProfile && myProfile.display_name) ? myProfile.display_name : 'Owner';
      if (authDot) authDot.classList.remove('hidden');
      authBtn.title = `Signed in as ${currentAuthUser.email} — tap to sign out`;
      authBtn.setAttribute('aria-label', `Signed in as ${currentAuthUser.email}`);
    } else if (currentAuthUser && myProfile && myProfile.username) {
      if (authLabel) authLabel.textContent = 'My list';
      if (authDot) authDot.classList.remove('hidden');
      authBtn.title = `Open your own TravelPins (@${myProfile.username})`;
      authBtn.setAttribute('aria-label', 'Open my TravelPins');
    } else if (currentAuthUser && currentAuthUser.email) {
      if (authLabel) authLabel.textContent = 'Sign out';
      if (authDot) authDot.classList.add('hidden');
      authBtn.title = `Signed in as ${currentAuthUser.email} — tap to sign out`;
      authBtn.setAttribute('aria-label', 'Signed in — tap to sign out');
    } else {
      if (authLabel) authLabel.textContent = 'Sign in';
      if (authDot) authDot.classList.add('hidden');
      authBtn.title = 'Sign in with Google to create or manage your TravelPins';
      authBtn.setAttribute('aria-label', 'Sign in with Google');
    }
  }

  updateHeroLabel();
}

// Global Map Instance & Markers
let map = null;
let mapMarkers = [];
let markerClusterGroup = null;

// ========================================================
// INITIALIZATION
// ========================================================
document.addEventListener('DOMContentLoaded', () => {
  // Mobile iOS active state immediate response
  document.addEventListener('touchstart', () => {}, { passive: true });

  // Apply view-only mode UI restrictions (owner unlocks after Supabase session verifies)
  applyAccessModeUI();

  loadPlaces();
  initMap();
  setupEventListeners();
  initPullToRefresh();
  if (window.innerWidth <= 768 && window.updateLayoutMode) {
    window.updateLayoutMode('grid');
  }
  renderApp();
  initStickyHeaderFilterDocking();
  lucide.createIcons();
  initSupabaseSyncAndAuth();
});

// Helper to get or construct a Google Maps URL for any place
function getPlaceMapUrl(place) {
  if (!place) return '';
  if (place.mapUrl && typeof place.mapUrl === 'string' && place.mapUrl.trim()) {
    return place.mapUrl.trim();
  }
  const lat = typeof place.lat === 'number' ? place.lat : parseFloat(place.lat);
  const lng = typeof place.lng === 'number' ? place.lng : parseFloat(place.lng);
  if (!isNaN(lat) && !isNaN(lng) && lat !== 0) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  if (place.name) {
    const q = place.name + (place.city ? ', ' + place.city : '') + (place.country ? ', ' + place.country : '');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }
  return '';
}

// Load places from localStorage or default to seed data
function loadPlaces() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    // Backward compatibility migration from legacy key
    if (!raw) {
      const legacyRaw = localStorage.getItem('mustvisit_places_v2');
      if (legacyRaw) {
        raw = legacyRaw;
        try {
          localStorage.setItem(STORAGE_KEY, legacyRaw);
        } catch (e) {}
      }
    }
    if (raw) {
      let parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Filter out all sample / demo places that are not in the Gokarna user list
        const demoPrefixes = ['tokyo-', 'rome-', 'paris-', 'ny-', 'bali-'];
        parsed = parsed.filter(p => !demoPrefixes.some(prefix => p.id && p.id.startsWith(prefix)));

        // Ensure all 8 Gokarna places from SEED_PLACES are present and up to date
        SEED_PLACES.forEach(seed => {
          const existing = parsed.find(p => p.id === seed.id);
          if (existing) {
            existing.address = seed.address;
            if (seed.photoUrl) {
              existing.photoUrl = seed.photoUrl;
            }
            if (seed.mapUrl) {
              existing.mapUrl = seed.mapUrl;
            }
            if (seed.lat && seed.lng) {
              existing.lat = seed.lat;
              existing.lng = seed.lng;
            }
          } else {
            parsed.push(seed);
          }
        });

        state.places = parsed;
        savePlacesToStorage();
      } else {
        state.places = [...SEED_PLACES];
        savePlacesToStorage();
      }
    } else {
      state.places = [...SEED_PLACES];
      savePlacesToStorage();
    }

    // Strip legacy price field, ensure address & photos, and populate mapUrl
    state.places.forEach(p => {
      delete p.price;
      const seed = SEED_PLACES.find(s => s.id === p.id);
      if (seed) {
        if (!p.address) p.address = seed.address || '';
        if (seed.photoUrl && !p.photoUrl) p.photoUrl = seed.photoUrl;
        if (seed.mapUrl && !p.mapUrl) p.mapUrl = seed.mapUrl;
        if (seed.lat && (!p.lat || p.lat === 0)) p.lat = seed.lat;
        if (seed.lng && (!p.lng || p.lng === 0)) p.lng = seed.lng;
      }
      if (!p.mapUrl) {
        p.mapUrl = getPlaceMapUrl(p);
      }
    });
    savePlacesToStorage();
  } catch (err) {
    console.error('Failed to parse local storage, loading seed data:', err);
    state.places = [...SEED_PLACES];
  }
}

function savePlacesToStorage(skipSync = false) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.places));
    if (!skipSync && typeof triggerSyncPush === 'function') {
      triggerSyncPush();
    }
  } catch (err) {
    console.error('Error saving to localStorage:', err);
  }
}

// ========================================================
// REAL-TIME CROSS-DEVICE SYNC MANAGER
// ========================================================
const SYNC_STORAGE_KEY = 'travelpins_sync_vault';
let syncDebounceTimer = null;
let syncPollInterval = null;
let syncState = {
  isLocal: false,
  status: 'offline', // 'online' | 'syncing' | 'offline'
  vaultCode: '',
  vaultUri: '',
  lastSynced: 0
};

function isLocalSyncServer() {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || /^192\.168\./.test(host) || /^10\./.test(host) || window.location.port === '3333';
}

function getSyncPairingUrl(vaultKey) {
  const base = window.location.origin + window.location.pathname;
  return `${base}?sync=${encodeURIComponent(vaultKey || '')}`;
}

function updateSyncUI() {
  const dot = document.getElementById('headerSyncDot');
  const label = document.getElementById('syncHeaderBtnLabel');
  const modalDot = document.getElementById('syncModalStatusDot');
  const modalText = document.getElementById('syncModalStatusText');
  const modalBadge = document.getElementById('syncModalVaultBadge');
  const lastSyncedEl = document.getElementById('syncModalLastSynced');
  const pairUrlInput = document.getElementById('syncPairUrlInput');
  const qrImg = document.getElementById('syncQrCodeImg');

  const statusClass = syncState.status === 'syncing' ? 'syncing' : (syncState.status === 'online' ? 'online' : 'offline');
  if (dot) dot.className = `sync-status-dot ${statusClass}`;
  if (modalDot) modalDot.className = `sync-status-dot ${statusClass}`;

  if (label) {
    if (syncState.status === 'syncing') {
      label.textContent = 'Syncing...';
    } else if (syncState.isLocal) {
      label.textContent = 'Local Wi-Fi';
    } else if (syncState.vaultUri) {
      label.textContent = 'Synced';
    } else {
      label.textContent = 'Pair';
    }
  }

  if (modalText) {
    if (syncState.status === 'syncing') {
      modalText.textContent = 'Syncing spots...';
    } else if (syncState.isLocal) {
      modalText.textContent = 'Local Wi-Fi Sync Active';
    } else if (syncState.vaultUri) {
      modalText.textContent = 'Cloud Sync Active';
    } else {
      modalText.textContent = 'Ready to Pair';
    }
  }

  if (modalBadge) {
    modalBadge.textContent = syncState.isLocal ? 'Wi-Fi: LAN' : `Vault: ${syncState.vaultCode || '...'}`;
  }

  if (lastSyncedEl) {
    if (!syncState.lastSynced) {
      lastSyncedEl.textContent = 'Last synced: Not yet';
    } else {
      const diffSec = Math.floor((Date.now() - syncState.lastSynced) / 1000);
      if (diffSec < 5) lastSyncedEl.textContent = 'Last synced: Just now';
      else if (diffSec < 60) lastSyncedEl.textContent = `Last synced: ${diffSec}s ago`;
      else lastSyncedEl.textContent = `Last synced: ${Math.floor(diffSec / 60)}m ago`;
    }
  }

  const pairKey = syncState.vaultUri
    ? syncState.vaultUri.replace('https://api.jsonstorage.net/v1/json/', '').replace(/\//g, '_')
    : (syncState.vaultCode || 'local-lan');

  const pairUrl = getSyncPairingUrl(pairKey);
  if (pairUrlInput && pairUrlInput.value !== pairUrl) {
    pairUrlInput.value = pairUrl;
  }
  if (qrImg && pairKey) {
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(pairUrl)}`;
    if (qrImg.getAttribute('src') !== qrSrc) {
      qrImg.setAttribute('src', qrSrc);
    }
  }
}

// ========================================================
// SUPABASE REAL-TIME AUTO-SYNC & GOOGLE OWNER AUTH
// ========================================================
function openSignOutModal() {
  const modal = document.getElementById('signOutModal');
  if (!modal) return;
  const emailEl = document.getElementById('signOutUserEmail');
  if (emailEl) emailEl.textContent = currentAuthUser?.email || 'your account';

  const confirmBtn = document.getElementById('confirmSignOutBtn');
  if (confirmBtn && !confirmBtn.dataset.bound) {
    confirmBtn.dataset.bound = 'true';
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      modal.classList.add('hidden');
      try {
        if (supabaseClient) {
          // Local sign-out clears the session immediately without hanging on network
          await supabaseClient.auth.signOut({ scope: 'local' });
        }
      } catch (e) {
        console.warn('Sign out fallback:', e);
      }
      // Guarantee no stale Supabase auth token survives refresh
      try {
        Object.keys(localStorage).forEach(k => {
          if (k.startsWith('sb-') && k.includes('auth-token')) {
            localStorage.removeItem(k);
          }
        });
      } catch (e) {}
      currentAuthUser = null;
      myProfile = null;
      pendingSuggestions = [];
      state.isReadOnly = true;
      applyAccessModeUI();
      updateMagicImportBanner();
      renderApp();
      confirmBtn.disabled = false;
      showToast('Signed out');
    });
  }

  const cancelBtn = document.getElementById('cancelSignOutBtn');
  if (cancelBtn && !cancelBtn.dataset.bound) {
    cancelBtn.dataset.bound = 'true';
    cancelBtn.addEventListener('click', () => {
      modal.classList.add('hidden');
    });
  }

  if (!modal.dataset.backdropBound) {
    modal.dataset.backdropBound = 'true';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  }

  modal.classList.remove('hidden');
}

async function handleAuthButtonClick(intent = 'signin') {
  if (!supabaseClient) {
    showToast('Cloud connection not ready yet. Please try again.');
    return;
  }
  if (currentAuthUser) {
    // If viewing someone else's list and user has their own profile, offer jump to their own list
    if (myProfile && viewedProfile && myProfile.user_id !== viewedProfile.user_id) {
      window.location.href = `${window.location.origin}${window.location.pathname}?u=${encodeURIComponent(myProfile.username)}`;
      return;
    }
    openSignOutModal();
    return;
  }
  try {
    sessionStorage.setItem('tp_auth_intent', intent === 'create' ? 'create' : 'signin');
  } catch (e) {}
  const redirectTo = window.location.origin + window.location.pathname + window.location.search;
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo }
  });
  if (error) {
    console.error('Google Sign-In error:', error);
    showToast('Google Sign-In error: ' + (error.message || 'Check provider setup'));
  }
}

async function fetchProfileByUsername(username) {
  if (!supabaseClient || !username) return null;
  const { data } = await supabaseClient
    .from('profiles')
    .select('user_id, username, display_name')
    .eq('username', username.toLowerCase())
    .maybeSingle();
  return data || null;
}

async function fetchProfileByUserId(userId) {
  if (!supabaseClient || !userId) return null;
  const { data } = await supabaseClient
    .from('profiles')
    .select('user_id, username, display_name')
    .eq('user_id', userId)
    .maybeSingle();
  return data || null;
}

function openProfileOnboardingModal() {
  const modal = document.getElementById('profileOnboardingModal');
  if (!modal) return;
  const confirmStep = document.getElementById('onboardingConfirmStep');
  const form = document.getElementById('profileOnboardingForm');
  const emailEl = document.getElementById('onboardingUserEmail');
  const nameInp = document.getElementById('onboardingDisplayName');
  const userInp = document.getElementById('onboardingUsername');
  const preview = document.getElementById('onboardingPreviewHandle');
  const errEl = document.getElementById('onboardingError');
  if (errEl) errEl.classList.add('hidden');
  if (emailEl) emailEl.textContent = currentAuthUser?.email || 'this Google account';

  let authIntent = 'signin';
  try {
    authIntent = sessionStorage.getItem('tp_auth_intent') || 'signin';
    sessionStorage.removeItem('tp_auth_intent');
  } catch (e) {}

  // If user clicked "+ Create yours", skip "No account found" and open the form directly.
  // If user clicked "Sign in", show the confirmation step first.
  if (authIntent === 'create') {
    if (confirmStep) confirmStep.classList.add('hidden');
    if (form) form.classList.remove('hidden');
  } else {
    if (confirmStep) confirmStep.classList.remove('hidden');
    if (form) form.classList.add('hidden');
  }

  const startCreateBtn = document.getElementById('onboardingStartCreateBtn');
  if (startCreateBtn && !startCreateBtn.dataset.bound) {
    startCreateBtn.dataset.bound = 'true';
    startCreateBtn.addEventListener('click', () => {
      if (confirmStep) confirmStep.classList.add('hidden');
      if (form) form.classList.remove('hidden');
      if (nameInp) nameInp.focus();
    });
  }

  const signOutAndDismiss = async () => {
    modal.classList.add('hidden');
    if (supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    currentAuthUser = null;
    myProfile = null;
    applyAccessModeUI();
    showToast('No problem — continuing to browse.');
  };

  const cancelBrowseBtn = document.getElementById('onboardingCancelBrowseBtn');
  if (cancelBrowseBtn && !cancelBrowseBtn.dataset.bound) {
    cancelBrowseBtn.dataset.bound = 'true';
    cancelBrowseBtn.addEventListener('click', signOutAndDismiss);
  }

  const backToConfirmBtn = document.getElementById('onboardingBackToConfirmBtn');
  if (backToConfirmBtn && !backToConfirmBtn.dataset.bound) {
    backToConfirmBtn.dataset.bound = 'true';
    backToConfirmBtn.addEventListener('click', signOutAndDismiss);
  }

  const metaName = (currentAuthUser?.user_metadata?.full_name || currentAuthUser?.user_metadata?.name || '').split(' ')[0] || '';
  if (nameInp && !nameInp.value) nameInp.value = metaName;
  const suggested = metaName.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20);
  if (userInp && !userInp.value && suggested.length >= 2) userInp.value = suggested;
  if (preview) preview.textContent = userInp?.value || 'yourname';

  if (userInp && !userInp.dataset.bound) {
    userInp.dataset.bound = 'true';
    userInp.addEventListener('input', () => {
      userInp.value = userInp.value.toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (preview) preview.textContent = userInp.value || 'yourname';
    });
  }

  if (form && !form.dataset.bound) {
    form.dataset.bound = 'true';
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentAuthUser || !supabaseClient) return;
      const displayName = (document.getElementById('onboardingDisplayName')?.value || '').trim();
      const username = (document.getElementById('onboardingUsername')?.value || '').trim().toLowerCase();
      const errBox = document.getElementById('onboardingError');
      const submitBtn = document.getElementById('onboardingSubmitBtn');
      if (!displayName || !/^[a-z0-9][a-z0-9_-]{1,31}$/.test(username)) {
        if (errBox) {
          errBox.textContent = 'Use a valid name and lowercase handle (2–32 chars, letters/numbers/-/_).';
          errBox.classList.remove('hidden');
        }
        return;
      }
      if (submitBtn) submitBtn.disabled = true;
      const { data, error } = await supabaseClient
        .from('profiles')
        .insert({ user_id: currentAuthUser.id, username, display_name: displayName })
        .select('user_id, username, display_name')
        .single();
      if (submitBtn) submitBtn.disabled = false;
      if (error) {
        if (errBox) {
          errBox.textContent = error.code === '23505'
            ? 'That username is already taken. Try another one!'
            : (error.message || 'Could not create profile.');
          errBox.classList.remove('hidden');
        }
        return;
      }
      myProfile = data;
      modal.classList.add('hidden');
      showToast(`Welcome, ${displayName}! Your TravelPins is ready.`);
      window.location.href = `${window.location.origin}${window.location.pathname}?u=${encodeURIComponent(username)}`;
    });
  }

  modal.classList.remove('hidden');
}

async function fetchPlacesFromSupabase(silent = true) {
  if (!supabaseClient) return;
  try {
    let query = supabaseClient
      .from('places')
      .select('id, data, updated_at, user_id')
      .order('updated_at', { ascending: false });

    if (viewedProfile && viewedProfile.user_id) {
      query = query.eq('user_id', viewedProfile.user_id);
    } else if (getRequestedUsername() !== DEFAULT_PROFILE_USERNAME) {
      state.places = [];
      renderApp();
      return;
    }

    const { data, error } = await query;
    if (error) {
      console.error('Supabase fetch error:', error);
      return;
    }
    if (Array.isArray(data)) {
      const remotePlaces = data
        .map(row => row.data)
        .filter(p => p && p.id && p.name);
      if (JSON.stringify(remotePlaces) !== JSON.stringify(state.places)) {
        state.places = remotePlaces;
        savePlacesToStorage(true);
        renderApp();
        if (!silent) showToast('Synced latest places');
      }
      syncState.status = 'online';
      syncState.lastSynced = Date.now();
    }
  } catch (e) {
    syncState.status = 'offline';
  }
}

async function uploadPhotoToSupabaseStorage(dataUrl, placeId) {
  if (!supabaseClient || state.isReadOnly || !currentAuthUser || !dataUrl || !dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const ext = blob.type === 'image/png' ? 'png' : (blob.type === 'image/webp' ? 'webp' : 'jpg');
    const safeId = String(placeId || 'place').replace(/[^a-zA-Z0-9_-]/g, '');
    const filePath = `${currentAuthUser.id}/${safeId}-${Date.now()}.${ext}`;
    const { error: uploadError } = await supabaseClient.storage
      .from('place-photos')
      .upload(filePath, blob, {
        contentType: blob.type || 'image/jpeg',
        upsert: true
      });
    if (uploadError) {
      console.warn('Storage upload error, keeping inline photo:', uploadError.message);
      return dataUrl;
    }
    const { data: pub } = supabaseClient.storage.from('place-photos').getPublicUrl(filePath);
    return (pub && pub.publicUrl) ? pub.publicUrl : dataUrl;
  } catch (e) {
    console.warn('Storage upload fallback:', e);
    return dataUrl;
  }
}

async function upsertPlaceToSupabase(placeData) {
  if (!supabaseClient || state.isReadOnly || !currentAuthUser) return;
  try {
    // Automatically store uploaded base64 photos in Supabase Storage bucket (saves database space)
    if (placeData.photoUrl && placeData.photoUrl.startsWith('data:image/')) {
      const storageUrl = await uploadPhotoToSupabaseStorage(placeData.photoUrl, placeData.id);
      if (storageUrl && storageUrl !== placeData.photoUrl) {
        placeData.photoUrl = storageUrl;
        const idx = state.places.findIndex(p => p.id === placeData.id);
        if (idx >= 0) {
          state.places[idx] = { ...state.places[idx], photoUrl: storageUrl };
          savePlacesToStorage(true);
        }
      }
    }

    const { error } = await supabaseClient
      .from('places')
      .upsert({
        id: placeData.id,
        user_id: currentAuthUser.id,
        data: placeData,
        updated_at: placeData.updatedAt || Date.now()
      }, { onConflict: 'id' });
    if (error) {
      console.error('Supabase save error:', error);
      showToast('Saved locally — cloud sync error: ' + error.message);
    }
  } catch (e) {
    showToast('Saved locally — will retry when online.');
  }
}

async function deletePlaceFromSupabase(id) {
  if (!supabaseClient || state.isReadOnly) return;
  try {
    const { error } = await supabaseClient
      .from('places')
      .delete()
      .eq('id', id);
    if (error) {
      console.error('Supabase delete error:', error);
      showToast('Cloud delete error: ' + error.message);
    }
  } catch (e) {
    showToast('Removed locally — check connection.');
  }
}

// ========================================================
// PHASE A: MAGIC IMPORT (PENDING SUGGESTIONS + GOOGLE CALENDAR)
// ========================================================
const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
let pendingSuggestions = [];
let activePendingSuggestionId = null;
let magicBannerDismissedForSession = false;

function isCalendarConnected() {
  try {
    return localStorage.getItem('tp_calendar_connected') === '1';
  } catch (e) {
    return false;
  }
}

function setCalendarConnected(val) {
  try {
    if (val) localStorage.setItem('tp_calendar_connected', '1');
    else localStorage.removeItem('tp_calendar_connected');
  } catch (e) {}
}

function parseCalendarEventToSuggestion(ev) {
  if (!ev || !ev.id) return null;
  const title = (ev.summary || '').trim();
  const location = (ev.location || '').trim();
  const description = (ev.description || '').trim();
  if (!title) return null;

  const combined = `${title} ${location} ${description}`.toLowerCase();

  // Skip obvious work/personal non-travel meetings
  const ignorePatterns = [
    /\b(standup|sync|sprint|retro|1:1|interview|zoom|meet\.google|teams\.microsoft|webinar|birthday|dentist|doctor|gym|workout|invoice due|bill due|reminder)\b/i
  ];
  const travelSignals = [
    { re: /\b(stay at|check[- ]?in|check[- ]?out|airbnb|hotel|resort|homestay|hostel|villa|makemytrip|booking\.com|goibibo|agoda|oyo|zostel)\b/i, category: 'Hotel' },
    { re: /\b(dinner|lunch|brunch|breakfast|reservation|table at|table for|cafe|restaurant|dineout|zomato|swiggy|eazydiner|bar|bistro)\b/i, category: 'Food place' },
    { re: /\b(tour|museum|fort|palace|temple|ticket|klook|getyourguide|viator|bookmyshow|experience|excursion|national park|safari)\b/i, category: 'Culture' }
  ];

  let matchedCategory = null;
  for (const sig of travelSignals) {
    if (sig.re.test(combined)) {
      matchedCategory = sig.category;
      break;
    }
  }
  if (!matchedCategory) {
    if (ignorePatterns.some(p => p.test(combined))) return null;
    return null;
  }

  // Clean common email/calendar prefixes from the place name
  let name = title
    .replace(/^(stay at|check[- ]?in(?:\s+at|\s*[-:])?|check[- ]?out(?:\s+from|\s*[-:])?|reservation(?:\s+at|\s*[-:])?|table(?:\s+for\s+\d+)?\s+at|dinner at|lunch at|breakfast at|brunch at|booking(?:\s+at|\s*[-:])?)\s+/i, '')
    .replace(/\s*\([^)]*confirmed[^)]*\)\s*/i, '')
    .trim();
  if (!name) name = title;

  // Derive city & country from location (handles Indian addresses like "Udaipur, Rajasthan 313001")
  const INDIAN_STATES = new Set([
    'andhra pradesh', 'arunachal pradesh', 'assam', 'bihar', 'chhattisgarh', 'goa', 'gujarat',
    'haryana', 'himachal pradesh', 'jharkhand', 'karnataka', 'kerala', 'madhya pradesh',
    'maharashtra', 'manipur', 'meghalaya', 'mizoram', 'nagaland', 'odisha', 'punjab',
    'rajasthan', 'sikkim', 'tamil nadu', 'telangana', 'tripura', 'uttar pradesh', 'uttarakhand',
    'west bengal', 'delhi', 'new delhi', 'chandigarh', 'puducherry', 'jammu and kashmir', 'ladakh'
  ]);
  let city = '';
  let country = '';
  if (location) {
    const parts = location
      .split(',')
      .map(s => s.replace(/\b\d{5,6}\b/g, '').trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const last = parts[parts.length - 1];
      const secondLast = parts[parts.length - 2];
      if (INDIAN_STATES.has(last.toLowerCase())) {
        country = 'India';
        city = secondLast;
      } else if (parts.length >= 3 && INDIAN_STATES.has(secondLast.toLowerCase())) {
        country = last;
        city = parts[parts.length - 3];
      } else {
        country = last;
        city = secondLast;
      }
    } else if (parts.length === 1) {
      city = parts[0];
    }
  }

  // Checkout / visit date (prefer end date for multi-day stays)
  const rawEnd = ev.end?.date || ev.end?.dateTime || ev.start?.date || ev.start?.dateTime || '';
  const eventDate = rawEnd ? rawEnd.slice(0, 10) : '';

  return {
    source: 'calendar',
    source_event_id: String(ev.id),
    name: name.slice(0, 80),
    city: city.slice(0, 50),
    country: country.slice(0, 50),
    category: matchedCategory,
    event_date: eventDate,
    address: location.slice(0, 160),
    notes: '',
    source_label: 'From Google Calendar',
    status: 'pending'
  };
}

function updateMagicImportBanner() {
  const banner = document.getElementById('magicImportBanner');
  if (!banner) return;

  // Owner-only: never show to signed-out users or visitors browsing someone else's list
  if (state.isReadOnly || !currentAuthUser) {
    banner.classList.add('hidden');
    return;
  }

  const titleEl = document.getElementById('magicImportBannerTitle');
  const subEl = document.getElementById('magicImportBannerSub');
  const btnEl = document.getElementById('magicImportBannerBtn');
  const calDot = document.getElementById('calStatusDot');
  const calBtn = document.getElementById('magicImportCalendarBtn');

  const connected = isCalendarConnected();
  if (calDot) calDot.style.backgroundColor = connected ? '#10b981' : '#cbdada';
  if (calBtn) calBtn.textContent = connected ? 'Sync now' : 'Connect';

  const count = pendingSuggestions.length;
  if (magicBannerDismissedForSession) {
    banner.classList.add('hidden');
    return;
  }

  if (count > 0) {
    if (titleEl) titleEl.textContent = count === 1 ? '1 place from your recent trips' : `${count} places from your recent trips`;
    if (subEl) subEl.textContent = 'Only visible to you · Tap to review & save';
    if (btnEl) btnEl.textContent = 'Review';
    banner.classList.remove('hidden');
  } else if (!connected) {
    if (titleEl) titleEl.textContent = 'Auto-detect stays & dining';
    if (subEl) subEl.textContent = 'Only visible to you · Connect Google Calendar';
    if (btnEl) btnEl.textContent = 'Connect';
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

async function loadPendingSuggestions() {
  if (!supabaseClient || state.isReadOnly || !currentAuthUser) {
    pendingSuggestions = [];
    updateMagicImportBanner();
    return;
  }
  try {
    const { data, error } = await supabaseClient
      .from('pending_suggestions')
      .select('id, source, source_event_id, name, city, country, category, event_date, address, notes, source_label, status')
      .eq('user_id', currentAuthUser.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    if (error) {
      console.warn('Could not load pending suggestions:', error);
      return;
    }
    pendingSuggestions = Array.isArray(data) ? data : [];
    updateMagicImportBanner();
    const modal = document.getElementById('magicImportModal');
    if (modal && !modal.classList.contains('hidden')) {
      renderMagicImportList();
    }
  } catch (e) {
    console.warn('Pending suggestions error:', e);
  }
}

async function connectGoogleCalendar() {
  if (!supabaseClient) return;
  try {
    sessionStorage.setItem('tp_calendar_sync_requested', '1');
  } catch (e) {}
  const redirectTo = window.location.origin + window.location.pathname + window.location.search;
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: 'google',
    options: {
      scopes: GOOGLE_CALENDAR_SCOPE,
      redirectTo,
      queryParams: { access_type: 'offline', prompt: 'consent' }
    }
  });
  if (error) {
    showToast('Could not connect Calendar: ' + (error.message || 'Check Google Cloud setup'));
  }
}

async function syncGoogleCalendarEvents(providerToken = null) {
  if (!supabaseClient || state.isReadOnly || !currentAuthUser) return;
  let token = providerToken;
  if (!token) {
    const { data } = await supabaseClient.auth.getSession();
    token = data?.session?.provider_token || null;
  }
  if (!token) {
    // Provider token expired after previous session — prompt quick reconnect
    connectGoogleCalendar();
    return;
  }

  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const params = new URLSearchParams({
      timeMin: thirtyDaysAgo.toISOString(),
      timeMax: now.toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '100'
    });
    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.status === 401 || res.status === 403) {
      setCalendarConnected(false);
      updateMagicImportBanner();
      showToast('Calendar access needed — enable Google Calendar API or reconnect.');
      return;
    }
    if (!res.ok) {
      showToast('Calendar sync failed. Please try again.');
      return;
    }

    setCalendarConnected(true);
    const json = await res.json();
    const items = Array.isArray(json.items) ? json.items : [];

    // Parse & skip places already saved in the user's TravelPins
    const existingKeys = new Set(
      (state.places || []).map(p => `${(p.name || '').trim().toLowerCase()}|${(p.city || '').trim().toLowerCase()}`)
    );
    const candidates = items
      .map(parseCalendarEventToSuggestion)
      .filter(s => s && !existingKeys.has(`${s.name.toLowerCase()}|${(s.city || '').toLowerCase()}`))
      .map(s => ({ ...s, user_id: currentAuthUser.id }));

    if (candidates.length > 0) {
      // ignoreDuplicates ensures previously skipped/added bookings NEVER come back
      await supabaseClient
        .from('pending_suggestions')
        .upsert(candidates, { onConflict: 'user_id,source,source_event_id', ignoreDuplicates: true });
    }

    await loadPendingSuggestions();
    if (pendingSuggestions.length > 0) {
      showToast(`Found ${pendingSuggestions.length} place${pendingSuggestions.length === 1 ? '' : 's'} from Calendar!`);
      openMagicImportModal();
    } else {
      showToast('Calendar synced — no new trips found in the last 30 days.');
    }
  } catch (e) {
    console.error('Calendar sync error:', e);
    showToast('Could not sync Google Calendar right now.');
  }
}

function formatSuggestionDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function renderMagicImportList() {
  const listEl = document.getElementById('magicImportList');
  if (!listEl) return;
  if (pendingSuggestions.length === 0) {
    listEl.innerHTML = `
      <div style="text-align: center; padding: 1.5rem 0.5rem; color: var(--stone-500);">
        <p style="font-size: 0.9rem; font-weight: 700; color: var(--stone-800);">You're all caught up!</p>
        <p style="font-size: 0.8rem; margin-top: 0.3rem;">Connect Google Calendar below to auto-detect past stays, flights &amp; dining reservations.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = pendingSuggestions.map(s => {
    const isFood = s.category === 'Food place';
    const dateLabel = s.event_date ? (s.category === 'Hotel' ? `Checked out ${formatSuggestionDate(s.event_date)}` : `Visited ${formatSuggestionDate(s.event_date)}`) : '';
    const meta = [s.city ? (s.country ? `${s.city}, ${s.country}` : s.city) : s.country, dateLabel].filter(Boolean).join(' · ');
    return `
      <div class="magic-import-card" data-suggestion-id="${escapeHtml(s.id)}">
        <div class="magic-import-card-top">
          <div style="min-width: 0;">
            <div class="magic-import-card-name">${escapeHtml(s.name)}</div>
            <div class="magic-import-card-meta">${escapeHtml(meta || 'Recent trip')}</div>
          </div>
          <span class="magic-import-cat-pill ${isFood ? 'is-food' : ''}">${escapeHtml(s.category || 'Hotel')}</span>
        </div>
        <div class="magic-import-source-badge">${s.source === 'calendar' ? '📅' : '✉️'} ${escapeHtml(s.source_label || 'From Google Calendar')}</div>
        <div class="magic-import-card-actions">
          <button type="button" class="btn-primary magic-add-btn" data-id="${escapeHtml(s.id)}" style="flex: 1; justify-content: center; padding: 0.52rem 0.9rem; font-size: 0.8rem;">
            Add to TravelPins
          </button>
          <button type="button" class="magic-import-skip-btn magic-skip-btn" data-id="${escapeHtml(s.id)}">
            Skip
          </button>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('.magic-add-btn').forEach(btn => {
    btn.addEventListener('click', () => acceptPendingSuggestion(btn.dataset.id));
  });
  listEl.querySelectorAll('.magic-skip-btn').forEach(btn => {
    btn.addEventListener('click', () => dismissPendingSuggestion(btn.dataset.id));
  });
}

function showMagicImportListView() {
  const listView = document.getElementById('magicImportListView');
  const emailView = document.getElementById('magicImportEmailView');
  if (listView) listView.classList.remove('hidden');
  if (emailView) emailView.classList.add('hidden');
}

async function ensureImportWebhookUrl() {
  const inp = document.getElementById('importWebhookUrlInput');
  if (!inp || !supabaseClient) return;
  try {
    let uid = currentAuthUser?.id || null;
    if (!uid) {
      const { data: sd } = await supabaseClient.auth.getSession();
      uid = sd?.session?.user?.id || null;
    }
    if (!uid) {
      inp.value = 'Sign in to view your webhook URL';
      return;
    }
    inp.value = 'Loading...';
    let { data: tokRow, error: selErr } = await supabaseClient
      .from('import_tokens')
      .select('token')
      .eq('user_id', uid)
      .maybeSingle();
    if (selErr) {
      inp.value = 'Error: ' + selErr.message;
      return;
    }
    if (!tokRow?.token) {
      const { data: inserted, error: insErr } = await supabaseClient
        .from('import_tokens')
        .insert({ user_id: uid })
        .select('token')
        .single();
      if (insErr) {
        inp.value = 'Error: ' + insErr.message;
        return;
      }
      tokRow = inserted;
    }
    if (tokRow?.token) {
      inp.value = `${SUPABASE_URL}/functions/v1/ingest-email?token=${tokRow.token}`;
    } else {
      inp.value = 'Could not load webhook URL';
    }
  } catch (e) {
    inp.value = 'Error: ' + (e?.message || 'Could not load webhook URL');
  }
}

async function openMagicImportEmailView() {
  const listView = document.getElementById('magicImportListView');
  const emailView = document.getElementById('magicImportEmailView');
  const statusEl = document.getElementById('receiptPasteStatus');
  if (statusEl) statusEl.classList.add('hidden');
  if (listView) listView.classList.add('hidden');
  if (emailView) emailView.classList.remove('hidden');
  ensureImportWebhookUrl();
  if (window.lucide) {
    try { lucide.createIcons(); } catch (e) {}
  }
}

async function handleParsePastedReceipt() {
  const textarea = document.getElementById('receiptPasteInput');
  const statusEl = document.getElementById('receiptPasteStatus');
  const btn = document.getElementById('parseReceiptBtn');
  const text = (textarea?.value || '').trim();
  if (!text) {
    if (statusEl) {
      statusEl.textContent = 'Please paste a booking confirmation or receipt first.';
      statusEl.style.color = '#dc2626';
      statusEl.classList.remove('hidden');
    }
    return;
  }
  if (!supabaseClient) return;
  const { data: sessionData } = await supabaseClient.auth.getSession();
  const jwt = sessionData?.session?.access_token;
  if (!jwt) {
    showToast('Please sign in first.');
    return;
  }

  if (btn) btn.disabled = true;
  if (statusEl) {
    statusEl.textContent = 'Detecting place details...';
    statusEl.style.color = 'var(--stone-500)';
    statusEl.classList.remove('hidden');
  }
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/ingest-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${jwt}`
      },
      body: JSON.stringify({ subject: '', text, is_paste: true })
    });
    const out = await res.json();
    if (!res.ok || out.ignored) {
      if (statusEl) {
        statusEl.textContent = out.error || 'Could not find a place name. Try including the full booking text.';
        statusEl.style.color = '#dc2626';
      }
      return;
    }
    if (textarea) textarea.value = '';
    if (statusEl) statusEl.classList.add('hidden');
    await loadPendingSuggestions();
    showMagicImportListView();
    showToast(`Detected "${out.suggestion?.name || 'place'}" — ready to review!`);
  } catch (e) {
    if (statusEl) {
      statusEl.textContent = 'Network error — please try again.';
      statusEl.style.color = '#dc2626';
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

function openMagicImportModal() {
  const modal = document.getElementById('magicImportModal');
  if (!modal) return;
  showMagicImportListView();
  renderMagicImportList();
  modal.classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
}

function closeMagicImportModal() {
  const modal = document.getElementById('magicImportModal');
  if (modal) modal.classList.add('hidden');
}

function acceptPendingSuggestion(id) {
  const s = pendingSuggestions.find(item => item.id === id);
  if (!s) return;
  activePendingSuggestionId = s.id;
  closeMagicImportModal();
  openPlaceModal();

  // Pre-fill normal Add Place form fields so user just adds rating/notes/photo
  const nameInp = document.getElementById('formName');
  const cityInp = document.getElementById('formCity');
  const countryInp = document.getElementById('formCountry');
  const addressInp = document.getElementById('formAddress');
  const mapUrlInp = document.getElementById('formMapUrl');
  const latInp = document.getElementById('formLat');
  const lngInp = document.getElementById('formLng');
  const catSel = document.getElementById('formCategory');
  const dateInp = document.getElementById('formVisitDate');
  const notesInp = document.getElementById('formNotes');

  if (nameInp) nameInp.value = s.name || '';
  if (cityInp) cityInp.value = s.city || '';
  if (countryInp) countryInp.value = s.country || '';
  if (addressInp) addressInp.value = s.address || '';
  if (catSel && s.category) catSel.value = s.category;
  if (dateInp && s.event_date) dateInp.value = s.event_date;
  if (notesInp && s.notes) notesInp.value = s.notes;

  // Auto-fill a working Google Maps link right away
  const mapsQuery = [s.name, s.address || s.city, s.country].filter(Boolean).join(', ');
  if (mapUrlInp && mapsQuery) {
    mapUrlInp.value = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`;
  }

  // Silently look up exact lat/lng via OpenStreetMap so the map pin lands automatically
  if (mapsQuery) {
    const simpleQuery = [s.name, s.city, s.country].filter(Boolean).join(', ');
    fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q=${encodeURIComponent(simpleQuery)}`)
      .then(r => r.ok ? r.json() : [])
      .then(results => {
        if (!Array.isArray(results) || !results.length) return;
        const hit = results[0];
        if (latInp && hit.lat) latInp.value = hit.lat;
        if (lngInp && hit.lon) lngInp.value = hit.lon;
        if (countryInp && !countryInp.value && hit.address?.country) {
          countryInp.value = hit.address.country;
        }
      })
      .catch(() => {});
  }
}

async function dismissPendingSuggestion(id) {
  if (!supabaseClient || !currentAuthUser) return;
  pendingSuggestions = pendingSuggestions.filter(item => item.id !== id);
  renderMagicImportList();
  updateMagicImportBanner();
  await supabaseClient
    .from('pending_suggestions')
    .update({ status: 'dismissed', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', currentAuthUser.id);
  showToast('Skipped — won’t ask again.');
  if (pendingSuggestions.length === 0) {
    closeMagicImportModal();
  }
}

async function handlePendingSuggestionAfterSave() {
  if (!activePendingSuggestionId || !supabaseClient || !currentAuthUser) return;
  const doneId = activePendingSuggestionId;
  activePendingSuggestionId = null;

  pendingSuggestions = pendingSuggestions.filter(item => item.id !== doneId);
  updateMagicImportBanner();
  await supabaseClient
    .from('pending_suggestions')
    .update({ status: 'added', updated_at: new Date().toISOString() })
    .eq('id', doneId)
    .eq('user_id', currentAuthUser.id);

  // If more suggestions remain, reopen the Review popup automatically; otherwise stay on main screen
  if (pendingSuggestions.length > 0) {
    openMagicImportModal();
  }
}

function initMagicImportUI() {
  const bannerBtn = document.getElementById('magicImportBannerBtn');
  if (bannerBtn && !bannerBtn.dataset.bound) {
    bannerBtn.dataset.bound = 'true';
    bannerBtn.addEventListener('click', () => {
      if (pendingSuggestions.length > 0) openMagicImportModal();
      else if (isCalendarConnected()) syncGoogleCalendarEvents();
      else connectGoogleCalendar();
    });
  }
  const dismissX = document.getElementById('magicImportBannerDismiss');
  if (dismissX && !dismissX.dataset.bound) {
    dismissX.dataset.bound = 'true';
    dismissX.addEventListener('click', () => {
      magicBannerDismissedForSession = true;
      updateMagicImportBanner();
    });
  }
  const closeBtn = document.getElementById('closeMagicImportModalBtn');
  if (closeBtn && !closeBtn.dataset.bound) {
    closeBtn.dataset.bound = 'true';
    closeBtn.addEventListener('click', closeMagicImportModal);
  }
  const modal = document.getElementById('magicImportModal');
  if (modal && !modal.dataset.backdropBound) {
    modal.dataset.backdropBound = 'true';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeMagicImportModal();
    });
  }
  const calBtn = document.getElementById('magicImportCalendarBtn');
  if (calBtn && !calBtn.dataset.bound) {
    calBtn.dataset.bound = 'true';
    calBtn.addEventListener('click', () => {
      if (isCalendarConnected()) syncGoogleCalendarEvents();
      else connectGoogleCalendar();
    });
  }
  const openEmailBtn = document.getElementById('openEmailImportSetupBtn');
  if (openEmailBtn && !openEmailBtn.dataset.bound) {
    openEmailBtn.dataset.bound = 'true';
    openEmailBtn.addEventListener('click', openMagicImportEmailView);
  }
  const backBtn = document.getElementById('backToMagicImportListBtn');
  if (backBtn && !backBtn.dataset.bound) {
    backBtn.dataset.bound = 'true';
    backBtn.addEventListener('click', showMagicImportListView);
  }
  const closeEmailBtn = document.getElementById('closeMagicImportEmailBtn');
  if (closeEmailBtn && !closeEmailBtn.dataset.bound) {
    closeEmailBtn.dataset.bound = 'true';
    closeEmailBtn.addEventListener('click', closeMagicImportModal);
  }
  const parseBtn = document.getElementById('parseReceiptBtn');
  if (parseBtn && !parseBtn.dataset.bound) {
    parseBtn.dataset.bound = 'true';
    parseBtn.addEventListener('click', handleParsePastedReceipt);
  }
  const copyFilterBtn = document.getElementById('copyGmailFilterBtn');
  if (copyFilterBtn && !copyFilterBtn.dataset.bound) {
    copyFilterBtn.dataset.bound = 'true';
    copyFilterBtn.addEventListener('click', async () => {
      const txt = document.getElementById('gmailFilterPreview')?.textContent?.trim() || '';
      try {
        await navigator.clipboard.writeText(txt);
        showToast('Gmail filter copied!');
      } catch (e) {
        showToast('Select and copy the filter text manually.');
      }
    });
  }
  const copyWebhookBtn = document.getElementById('copyWebhookUrlBtn');
  if (copyWebhookBtn && !copyWebhookBtn.dataset.bound) {
    copyWebhookBtn.dataset.bound = 'true';
    copyWebhookBtn.addEventListener('click', async () => {
      const txt = document.getElementById('importWebhookUrlInput')?.value || '';
      if (!txt || txt === 'Loading...') return;
      try {
        await navigator.clipboard.writeText(txt);
        showToast('Webhook URL copied!');
      } catch (e) {
        showToast('Select and copy the URL manually.');
      }
    });
  }
  const fromAddBtn = document.getElementById('openMagicImportFromAddBtn');
  if (fromAddBtn && !fromAddBtn.dataset.bound) {
    fromAddBtn.dataset.bound = 'true';
    fromAddBtn.addEventListener('click', () => {
      closePlaceModal();
      openMagicImportModal();
    });
  }
}

async function initSupabaseSyncAndAuth() {
  const authBtn = document.getElementById('authAccountBtn');
  if (authBtn && !authBtn.dataset.bound) {
    authBtn.dataset.bound = 'true';
    authBtn.addEventListener('click', () => handleAuthButtonClick('signin'));
  }
  const createYoursBtn = document.getElementById('createYoursBtn');
  if (createYoursBtn && !createYoursBtn.dataset.bound) {
    createYoursBtn.dataset.bound = 'true';
    createYoursBtn.addEventListener('click', () => handleAuthButtonClick('create'));
  }
  const mobileCreateYoursFab = document.getElementById('mobileCreateYoursFab');
  if (mobileCreateYoursFab && !mobileCreateYoursFab.dataset.bound) {
    mobileCreateYoursFab.dataset.bound = 'true';
    mobileCreateYoursFab.addEventListener('click', () => handleAuthButtonClick('create'));
  }

  if (!window.supabase || !window.supabase.createClient) {
    console.warn('Supabase SDK not loaded — falling back to local view.');
    applyAccessModeUI();
    renderApp();
    return;
  }

  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });

  // 1. Restore existing session & load requested profile (?u=..., defaults to 'tejaswee')
  const { data: sessionData } = await supabaseClient.auth.getSession();
  currentAuthUser = sessionData && sessionData.session ? sessionData.session.user : null;

  const requestedUsername = getRequestedUsername();
  viewedProfile = await fetchProfileByUsername(requestedUsername);

  if (currentAuthUser) {
    myProfile = await fetchProfileByUserId(currentAuthUser.id);
    if (!myProfile) {
      openProfileOnboardingModal();
    }
  }

  applyAccessModeUI();
  initMagicImportUI();
  renderApp();

  if (!state.isReadOnly && currentAuthUser) {
    await loadPendingSuggestions();
    let shouldSyncCal = false;
    try {
      if (sessionStorage.getItem('tp_calendar_sync_requested') === '1') {
        shouldSyncCal = true;
        sessionStorage.removeItem('tp_calendar_sync_requested');
      }
    } catch (e) {}
    if (shouldSyncCal) {
      syncGoogleCalendarEvents(sessionData?.session?.provider_token || null);
    }
  }

  // 2. Keep UI & permissions in sync on sign-in / sign-out across tabs
  supabaseClient.auth.onAuthStateChange(async (event, session) => {
    const prevReadOnly = state.isReadOnly;
    currentAuthUser = session ? session.user : null;
    if (currentAuthUser) {
      myProfile = await fetchProfileByUserId(currentAuthUser.id);
      if (!myProfile && event === 'SIGNED_IN') {
        openProfileOnboardingModal();
      }
    } else {
      myProfile = null;
      pendingSuggestions = [];
    }
    applyAccessModeUI();
    updateMagicImportBanner();
    if (!state.isReadOnly && currentAuthUser) {
      loadPendingSuggestions();
    }
    if (prevReadOnly !== state.isReadOnly) {
      renderApp();
      if (event === 'SIGNED_IN' && currentAuthUser && myProfile) {
        if (!state.isReadOnly) {
          showToast(`Welcome back, ${myProfile.display_name}! Edit mode unlocked.`);
        } else {
          showToast(`Signed in as ${myProfile.display_name} — viewing ${viewedProfile?.display_name || 'list'}.`);
        }
      }
    }
  });

  // 3. Load live shared places immediately for everyone (owner & view-only visitors)
  await fetchPlacesFromSupabase(true);

  // 4. Subscribe to real-time updates (any add/edit/delete or new suggestion reflects instantly)
  if (supabaseRealtimeChannel) {
    supabaseClient.removeChannel(supabaseRealtimeChannel);
  }
  supabaseRealtimeChannel = supabaseClient
    .channel('public:places')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'places' }, () => {
      fetchPlacesFromSupabase(true);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pending_suggestions' }, () => {
      if (!state.isReadOnly && currentAuthUser) loadPendingSuggestions();
    })
    .subscribe();

  // 5. Refresh automatically when returning to the app on mobile or coming back online
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      fetchPlacesFromSupabase(true);
      if (!state.isReadOnly && currentAuthUser) loadPendingSuggestions();
    }
  });
  window.addEventListener('online', () => {
    fetchPlacesFromSupabase(false);
  });
}

function triggerSyncPush() {
  // Handled directly per-place by upsertPlaceToSupabase / deletePlaceFromSupabase
}

async function pullFromSync(silent = true) {
  await fetchPlacesFromSupabase(silent);
}

// ========================================================
// LEGACY SYNC STUBS (kept harmless for compatibility)
// ========================================================
async function initDeviceSync() {
  await initSupabaseSyncAndAuth();
}

function saveSyncVault() {}

async function createCloudVault() {
  const code = 'TRV-' + Math.random().toString(36).substring(2, 6).toUpperCase();
  syncState.vaultCode = code;
  syncState.status = 'syncing';
  updateSyncUI();

  try {
    const res = await fetch('https://api.jsonstorage.net/v1/json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vaultCode: code,
        places: state.places,
        updatedAt: Date.now()
      })
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.uri) {
        syncState.vaultUri = data.uri;
        syncState.lastSynced = Date.now();
        syncState.status = 'online';
        saveSyncVault();
        updateSyncUI();
      }
    }
  } catch (e) {
    syncState.status = 'offline';
    updateSyncUI();
  }
}

// Legacy jsonstorage.net sync functions removed — replaced by Supabase real-time sync above.

function openSyncModal() {
  const modal = document.getElementById('syncModal');
  if (!modal) return;
  updateSyncUI();
  modal.classList.remove('hidden');
  onModalOpen();
  if (window.lucide) lucide.createIcons();
}

function closeSyncModal() {
  const modal = document.getElementById('syncModal');
  if (!modal) return;
  modal.classList.add('hidden');
  onModalClose();
}

// ========================================================
// ========================================================
// LEAFLET MAP INTEGRATION (Google Maps)
// ========================================================
function initMap() {
  const mapContainer = document.getElementById('travelMap');
  if (!mapContainer) return;

  map = L.map('travelMap', {
    zoomControl: true,
    scrollWheelZoom: true
  }).setView([14.555, 74.313], 14);

  // Google Maps standard road and terrain tile layer
  L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
    subdomains: ['0', '1', '2', '3'],
    maxZoom: 20,
    attribution: '&copy; Google Maps'
  }).addTo(map);

  // In split view: Never allow popups to open on the map
  map.on('popupopen', () => {
    if (state.viewMode === 'split') {
      map.closePopup();
    } else {
      if (window.lucide) lucide.createIcons();
    }
  });

  // Clicking empty map background clears active card highlights
  map.on('click', (e) => {
    if (e.originalEvent && !e.originalEvent.target.closest('.airbnb-pin-wrapper')) {
      document.querySelectorAll('.place-card.card-selected-active').forEach(c => {
        c.classList.remove('card-map-highlighted', 'card-selected-active');
      });
      document.querySelectorAll('.airbnb-pin-wrapper.active').forEach(p => p.classList.remove('active'));
    }
  });

  setTimeout(() => {
    if (map) map.invalidateSize();
  }, 250);
}

function updateMapMarkers(filteredPlaces) {
  if (!map) return;

  if (markerClusterGroup) {
    try {
      markerClusterGroup.clearLayers();
      map.removeLayer(markerClusterGroup);
    } catch (err) {}
    markerClusterGroup = null;
  }
  mapMarkers.forEach(m => map.removeLayer(m));
  mapMarkers = [];

  const validPlaces = filteredPlaces.filter(p => typeof p.lat === 'number' && typeof p.lng === 'number' && !isNaN(p.lat) && !isNaN(p.lng));

  const countEl = document.getElementById('mapMarkerCount');
  if (countEl) {
    countEl.textContent = `(${validPlaces.length} pin${validPlaces.length === 1 ? '' : 's'})`;
  }

  if (validPlaces.length === 0) return;

  const bounds = [];

  // 5. Pins group and split on the map: Leaflet MarkerCluster integration
  const hasClusterPlugin = typeof L.markerClusterGroup === 'function';
  if (hasClusterPlugin) {
    markerClusterGroup = L.markerClusterGroup({
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      spiderfyOnMaxZoom: true,
      maxClusterRadius: 40,
      animate: true,
      animateAddingMarkers: true,
      iconCreateFunction: function(cluster) {
        const count = cluster.getChildCount();
        const sizeClass = count > 10 ? 'cluster-bubble-large' : '';
        return L.divIcon({
          html: `<div class="cluster-bubble ${sizeClass}" title="${count} spots">${count}</div>`,
          className: 'custom-cluster-icon',
          iconSize: [40, 40],
          iconAnchor: [20, 20]
        });
      }
    });
  }

  validPlaces.forEach(place => {
    const normCat = normalizeCategory(place.category);
    const cat = CATEGORIES[normCat] || CATEGORIES.food;
    const isVisited = place.visited !== false;
    const stars = getPlaceStars(place);

    const isJustAdded = state.justAddedPlaceId === place.id;

    // Airbnb-style Interactive Marker Pin (with 60fps spring pin drop & water ripple)
    const pinHtml = `
      <div class="airbnb-pin-wrapper ${isJustAdded ? 'pin-dropping' : ''}" data-id="${place.id}" title="${escapeHtml(place.name)}">
        ${isJustAdded ? `<div class="pin-drop-ripple" style="--ripple-color: ${cat.color};"></div>` : ''}
        <div class="airbnb-pin-pill">
          <span class="airbnb-pin-emoji">${cat.emoji}</span>
          <span class="airbnb-pin-title">${escapeHtml(place.name)}</span>
          ${isVisited && stars ? `<span class="airbnb-pin-stars"><span style="color:#f59e0b">★</span>${stars}</span>` : ''}
        </div>
        <div class="airbnb-pin-pointer"></div>
      </div>
    `;

    const customIcon = L.divIcon({
      html: pinHtml,
      className: 'custom-airbnb-pin',
      iconSize: [0, 0],
      iconAnchor: [0, 0],
      popupAnchor: [0, -38]
    });

    const marker = L.marker([place.lat, place.lng], { icon: customIcon });
    if (markerClusterGroup) {
      markerClusterGroup.addLayer(marker);
    } else {
      marker.addTo(map);
    }

    const hasPhoto = !!(place.photoUrl && place.photoUrl.trim());
    const photo = hasPhoto ? place.photoUrl.trim() : '';

    // Card Popup (Mirrors main card UI)
    const popupContent = `
      <div class="place-card map-popup-place-card">
        <!-- Card Image & Overlay Badges -->
        <div class="card-image-box ${!hasPhoto ? 'card-image-box-empty' : ''}" 
             style="${!hasPhoto ? `background: linear-gradient(135deg, ${cat.bgLight} 0%, #f8fafc 100%); display: flex; align-items: center; justify-content: center; position: relative;` : ''}">
          ${hasPhoto ? `
            <img 
              src="${escapeHtml(photo)}" 
              alt="${escapeHtml(place.name)}" 
              loading="lazy"
              onerror="this.style.display='none'; this.parentElement.classList.add('card-image-box-empty');"
            >
            <div class="card-image-overlay"></div>
          ` : `
            <div class="card-empty-photo-placeholder" style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.4rem; pointer-events: none;">
              <div style="width: 44px; height: 44px; border-radius: 50%; background: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 1.4rem; box-shadow: 0 4px 12px rgba(11, 40, 44, 0.06); border: 1px solid ${cat.color}25;">
                ${cat.emoji}
              </div>
              <span style="font-size: 0.72rem; font-weight: 500; color: var(--stone-400);">No photo added yet</span>
            </div>
          `}

          <!-- Type of spot -->
          <div class="card-badge-top-left" style="background-color: ${cat.bgLight}; color: ${cat.textDark}; border: 1px solid ${cat.color}35;">
            <span>${cat.emoji}</span>
            <span>${cat.label}</span>
          </div>

          <!-- Rating / Status -->
          ${isVisited && stars ? `
            <div class="card-badge-top-right map-popup-star-badge" style="background-color: #ffffff; color: var(--stone-900); border: 1px solid var(--stone-200); box-shadow: 0 2px 6px rgba(11, 40, 44, 0.08);">
              <span style="color: #f59e0b; font-weight: 700;">★</span>
              <span style="font-weight: 700;">${stars}</span>
            </div>
          ` : ''}
        </div>

        <!-- Card Body -->
        <div class="card-body">
          <div style="display: flex; flex-direction: column; gap: 0.45rem;">
            <!-- Place name & Status/Date tag -->
            <div class="card-title-row">
              <h3 class="card-title">${escapeHtml(place.name)}</h3>
              ${isVisited ? (place.visitDate ? `
                <span class="card-status-chip chip-date">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 11px; height: 11px;"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="3" y1="10" y2="10"/></svg>
                  <span>${escapeHtml(formatVisitDate(place.visitDate))}</span>
                </span>
              ` : '') : `
                <span class="card-status-chip chip-saw-on-way" 
                      onclick="window.editPlace('${place.id}');"
                      title="Saw on the way — click to edit">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 11px; height: 11px;"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                  <span>Saw on the way</span>
                </span>
              `}
            </div>

            <!-- Location (Address, City, Country) -->
            <div class="card-location-row">
              <div class="card-location-text">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 12px; height: 12px; color: var(--brand-600); flex-shrink: 0;"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                <span class="card-location-label" title="${escapeHtml((place.address ? place.address + ', ' : '') + place.city + ', ' + place.country)}">
                  ${place.address ? `${escapeHtml(place.address)}, ` : ''}${escapeHtml(place.city)}${place.country ? `, ${escapeHtml(place.country)}` : ''}
                </span>
              </div>
            </div>

            <!-- Note & personal memory -->
            ${place.notes ? `
              <p class="card-notes">
                "${escapeHtml(place.notes)}"
              </p>
            ` : ''}
          </div>

          <!-- Action Bar: Google maps link & Actions -->
          <div class="card-footer">
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              ${getPlaceMapUrl(place) ? `
                <a 
                  href="${escapeHtml(getPlaceMapUrl(place))}" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  class="card-footer-btn"
                  style="background-color: var(--brand-100); color: var(--brand-700); text-decoration: none;"
                  title="Open Google maps link"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 13px; height: 13px;"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                  <span>Google maps</span>
                </a>
              ` : ''}
            </div>

            <div style="display: flex; align-items: center; gap: 0.35rem;">
              <button 
                onclick="window.shareSinglePlace('${place.id}')" 
                class="card-action-btn"
                title="Share this spot"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 14px; height: 14px; color: var(--brand-600);"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
              </button>

              ${!state.isReadOnly ? `
                <button 
                  type="button" 
                  onclick="window.editPlace('${place.id}')" 
                  class="card-action-btn"
                  title="Edit place"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 14px; height: 14px; color: var(--stone-600);"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
                </button>
              ` : ''}
            </div>
          </div>
        </div>
      </div>
    `;

    marker.bindPopup(popupContent);
    // Remove Leaflet's auto-open on click handler so popup doesn't open automatically
    marker.off('click', marker._openPopup, marker);

    // Two-way interaction: hovering pin highlights card, clicking scrolls & highlights card
    marker.on('mouseover', () => {
      const pinEl = document.querySelector(`.airbnb-pin-wrapper[data-id="${place.id}"]`);
      if (pinEl) pinEl.classList.add('highlighted');
      const cardEl = document.querySelector(`.place-card[data-id="${place.id}"]`);
      if (cardEl) cardEl.classList.add('card-map-highlighted');
    });

    marker.on('mouseout', () => {
      const pinEl = document.querySelector(`.airbnb-pin-wrapper[data-id="${place.id}"]`);
      if (pinEl) pinEl.classList.remove('highlighted');
      const cardEl = document.querySelector(`.place-card[data-id="${place.id}"]`);
      if (cardEl && !cardEl.classList.contains('card-selected-active')) {
        cardEl.classList.remove('card-map-highlighted');
      }
    });

    marker.on('click', () => {
      if (state.viewMode === 'map') {
        // Map-only view: show popup on the map
        marker.openPopup();
      } else {
        // Split view: NEVER show any new card on the map. ONLY highlight the card on side!
        if (map) map.closePopup();

        // Clear existing highlights on other cards and pins
        document.querySelectorAll('.place-card.card-map-highlighted').forEach(c => {
          c.classList.remove('card-map-highlighted', 'card-selected-active');
          if (c._highlightTimer) clearTimeout(c._highlightTimer);
        });
        document.querySelectorAll('.airbnb-pin-wrapper.active').forEach(p => p.classList.remove('active'));

        // Highlight this pin chip on map
        const pinEl = document.querySelector(`.airbnb-pin-wrapper[data-id="${place.id}"]`);
        if (pinEl) pinEl.classList.add('active');

        // Scroll to and highlight card on the side
        const cardEl = document.querySelector(`.place-card[data-id="${place.id}"]`);
        if (cardEl) {
          cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          cardEl.classList.add('card-map-highlighted', 'card-selected-active');
          cardEl._highlightTimer = setTimeout(() => {
            cardEl.classList.remove('card-map-highlighted', 'card-selected-active');
            if (pinEl) pinEl.classList.remove('active');
          }, 3500);
        }
      }
    });

    mapMarkers.push(marker);
    bounds.push([place.lat, place.lng]);
  });

  if (markerClusterGroup) {
    map.addLayer(markerClusterGroup);
  }

  if (state.justAddedPlaceId) {
    const justAddedPlace = validPlaces.find(p => p.id === state.justAddedPlaceId);
    if (justAddedPlace && map) {
      map.setView([justAddedPlace.lat, justAddedPlace.lng], Math.max(map.getZoom(), 15), { animate: true });
    }

    // Light haptic tap on mobile when the pin bounces on landing (~320ms)
    setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate([15]); // Subtle, crisp haptic tap
        } catch (e) {}
      }
    }, 320);

    // Clean up animation classes after drop & ripple finish
    const targetPlaceId = state.justAddedPlaceId;
    setTimeout(() => {
      const dropEl = document.querySelector(`.airbnb-pin-wrapper[data-id="${targetPlaceId}"]`);
      if (dropEl) {
        dropEl.classList.remove('pin-dropping');
        const ripple = dropEl.querySelector('.pin-drop-ripple');
        if (ripple) ripple.remove();
      }
      if (state.justAddedPlaceId === targetPlaceId) {
        state.justAddedPlaceId = null;
      }
    }, 1200);
  } else if (bounds.length > 0) {
    if (bounds.length === 1) {
      map.setView(bounds[0], 15);
    } else {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
    }
  }
}

function fitMapToMarkers() {
  if (!map || mapMarkers.length === 0) return;
  const group = new L.featureGroup(mapMarkers);
  map.fitBounds(group.getBounds(), { padding: [50, 50], maxZoom: 16 });
}

// ========================================================
// FILTERING & SORTING LOGIC
// ========================================================
function getFilteredPlaces() {
  return state.places.filter(place => {
    // Level 1: City filter
    if (state.selectedCity !== 'all' && place.city.toLowerCase() !== state.selectedCity.toLowerCase()) {
      return false;
    }

    // Level 2: Types of spots (Category filter)
    if (state.selectedCategory !== 'all') {
      const placeCat = normalizeCategory(place.category);
      if (placeCat !== state.selectedCategory) {
        return false;
      }
    }

    // Highly Recommended only toggle
    if (state.mustVisitsOnly && place.rating !== 'must_visit') {
      return false;
    }

    // Only Visited toggle
    if (state.onlyVisited && place.visited === false) {
      return false;
    }

    // Text search filter
    if (state.searchQuery.trim() !== '') {
      const q = state.searchQuery.toLowerCase();
      const matchName = place.name.toLowerCase().includes(q);
      const matchCity = place.city.toLowerCase().includes(q);
      const matchCountry = place.country.toLowerCase().includes(q);
      const matchAddress = (place.address || '').toLowerCase().includes(q);
      const matchNotes = (place.notes || '').toLowerCase().includes(q);

      if (!matchName && !matchCity && !matchCountry && !matchAddress && !matchNotes) {
        return false;
      }
    }

    return true;
  }).sort((a, b) => {
    if (state.sortBy === 'recent') {
      return (b.createdAt || 0) - (a.createdAt || 0);
    }
    if (state.sortBy === 'rating') {
      return getPlaceStars(b) - getPlaceStars(a);
    }
    if (state.sortBy === 'name') {
      return a.name.localeCompare(b.name);
    }
    if (state.sortBy === 'city') {
      return a.city.localeCompare(b.city);
    }
    return 0;
  });
}

function getCityCounts() {
  const counts = {};
  const displayNames = {};
  state.places.forEach(p => {
    const raw = (p.city || '').trim();
    if (!raw) return;
    const key = raw.toLowerCase();
    // Prefer an already-capitalized display label (e.g. "Jaipur" over "jaipur")
    if (!displayNames[key] || (displayNames[key][0] === displayNames[key][0].toLowerCase() && raw[0] === raw[0].toUpperCase())) {
      displayNames[key] = raw;
    }
    counts[key] = (counts[key] || 0) + 1;
  });
  const result = {};
  Object.keys(counts).forEach(key => {
    result[displayNames[key]] = counts[key];
  });
  return result;
}

function getCategoryCounts() {
  const scopedPlaces = (state.selectedCity && state.selectedCity !== 'all')
    ? state.places.filter(p => (p.city || '').toLowerCase() === state.selectedCity.toLowerCase())
    : state.places;
  const counts = { all: scopedPlaces.length };
  Object.keys(CATEGORIES).forEach(k => counts[k] = 0);
  scopedPlaces.forEach(p => {
    const norm = normalizeCategory(p.category);
    if (counts[norm] !== undefined) {
      counts[norm]++;
    }
  });
  return counts;
}

// ========================================================
// RENDERING
// ========================================================
function renderApp() {
  const filtered = getFilteredPlaces();

  renderStats();
  renderCityDropdown();
  renderCategoryCounts();
  renderCards(filtered);
  updateMapMarkers(filtered);
  updateFilterDescription(filtered.length);

  lucide.createIcons();
}

function renderStats() {
  const uniqueCities = new Set(state.places.map(p => (p.city || '').trim().toLowerCase()).filter(Boolean)).size;
  const visitedCount = state.places.filter(p => p.visited !== false).length;

  const citiesEl = document.getElementById('statCitiesCount');
  if (citiesEl) citiesEl.textContent = uniqueCities;

  const visitedEl = document.getElementById('statVisitedCount');
  if (visitedEl) visitedEl.textContent = visitedCount;

  const placesEl = document.getElementById('statPlacesCount');
  if (placesEl) placesEl.textContent = state.places.length;
}

// Render Level 1: City Dropdown
function renderCityDropdown() {
  const select = document.getElementById('citySelect');
  if (!select) return;

  const cityCounts = getCityCounts();
  const sortedCities = Object.keys(cityCounts).sort();

  let html = `<option value="all">All cities (${sortedCities.length})</option>`;
  sortedCities.forEach(city => {
    const isSelected = state.selectedCity.toLowerCase() === city.toLowerCase();
    html += `<option value="${escapeHtml(city)}" ${isSelected ? 'selected' : ''}>${escapeHtml(city)}</option>`;
  });

  select.innerHTML = html;
  select.value = state.selectedCity;
}

// Render Level 2: Spot Types Counts
function renderCategoryCounts() {
  const catCounts = getCategoryCounts();
  document.getElementById('catCount-all').textContent = catCounts.all;
  Object.keys(CATEGORIES).forEach(cat => {
    const el = document.getElementById(`catCount-${cat}`);
    if (el) el.textContent = catCounts[cat] || 0;
  });

  document.querySelectorAll('#categoryFilters .category-pill').forEach(btn => {
    const c = btn.getAttribute('data-category');
    if (c === state.selectedCategory) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
}

function updateFilterDescription(count) {
  document.getElementById('displayedCount').textContent = count;
  let desc = '';
  if (state.selectedCity !== 'all') {
    desc += ` in ${state.selectedCity}`;
  }
  if (state.selectedCategory !== 'all') {
    desc += ` • ${CATEGORIES[state.selectedCategory]?.label || state.selectedCategory}`;
  }
  if (state.mustVisitsOnly) {
    desc += ` • Highly Recommended Only`;
  }
  if (state.onlyVisited) {
    desc += ` • Visited only`;
  }
  if (state.searchQuery.trim()) {
    desc += ` matching "${escapeHtml(state.searchQuery)}"`;
  }
  document.getElementById('activeFilterDesc').textContent = desc;
}

function renderCards(places) {
  const grid = document.getElementById('placesGrid');
  const emptyState = document.getElementById('emptyState');
  if (!grid) return;

  // 1. Capture First positions of existing cards for 60fps FLIP animation
  const existingCards = Array.from(grid.querySelectorAll('.place-card'));
  const firstPositions = new Map();
  existingCards.forEach(card => {
    const id = card.getAttribute('data-id');
    if (id) {
      firstPositions.set(id, card.getBoundingClientRect());
    }
  });

  if (places.length === 0) {
    grid.innerHTML = '';
    emptyState?.classList.remove('hidden');
    if (emptyState) emptyState.style.display = 'flex';
    return;
  }

  emptyState?.classList.add('hidden');
  if (emptyState) emptyState.style.display = 'none';

  grid.innerHTML = '';
  const newCards = [];

  places.forEach(place => {
    const normCat = normalizeCategory(place.category);
    const cat = CATEGORIES[normCat] || CATEGORIES.food;
    const ratingInfo = RATINGS[place.rating] || RATINGS.must_visit;
    const hasPhoto = !!(place.photoUrl && place.photoUrl.trim());
    const photo = hasPhoto ? place.photoUrl.trim() : '';

    const isVisited = place.visited !== false;
    const stars = getPlaceStars(place);

    const badgeTopRight = isVisited ? `
      <div class="card-badge-top-right" style="background-color: #ffffff; color: var(--stone-900); border: 1px solid var(--stone-200); box-shadow: 0 2px 6px rgba(11, 40, 44, 0.08);">
        <span style="color: #f59e0b; font-weight: 700;">★</span>
        <span style="font-weight: 700;">${stars || 5}</span>
      </div>
    ` : '';

    const card = document.createElement('div');
    card.className = 'place-card';
    card.setAttribute('data-id', place.id);

    // Two-way sync: Hovering card highlights map pin
    card.addEventListener('mouseenter', () => {
      const pinEl = document.querySelector(`.airbnb-pin-wrapper[data-id="${place.id}"]`);
      if (pinEl) {
        pinEl.classList.add('highlighted');
        const markerIcon = pinEl.closest('.leaflet-marker-icon');
        if (markerIcon) markerIcon.style.zIndex = '99999';
      }
    });

    card.addEventListener('mouseleave', () => {
      const pinEl = document.querySelector(`.airbnb-pin-wrapper[data-id="${place.id}"]`);
      if (pinEl) {
        pinEl.classList.remove('highlighted');
        const markerIcon = pinEl.closest('.leaflet-marker-icon');
        if (markerIcon) markerIcon.style.zIndex = '';
      }
    });

    card.innerHTML = `
      <!-- Card Image & Overlay Badges: Photo, Type of spot, Rating -->
      <div class="card-image-box ${!hasPhoto ? 'card-image-box-empty' : ''}" 
           onclick="window.centerOnMap(${place.lat}, ${place.lng}, '${place.id}')" 
           style="cursor: pointer; ${!hasPhoto ? `background: linear-gradient(135deg, ${cat.bgLight} 0%, #f8fafc 100%); display: flex; align-items: center; justify-content: center; position: relative;` : ''}" 
           title="${hasPhoto ? 'Show on map' : 'Show on map • Click edit to add photo'}">
        ${hasPhoto ? `
          <img 
            src="${escapeHtml(photo)}" 
            alt="${escapeHtml(place.name)}" 
            loading="lazy"
            onerror="this.style.display='none'; this.parentElement.classList.add('card-image-box-empty');"
          >
          <div class="card-image-overlay"></div>
        ` : `
          <div class="card-empty-photo-placeholder" style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.4rem; pointer-events: none; width: 100%; height: 100%;">
            <div class="desktop-empty-wrapper" style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.4rem;">
              <div style="width: 48px; height: 48px; border-radius: 50%; background: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; box-shadow: 0 4px 12px rgba(11, 40, 44, 0.06); border: 1px solid ${cat.color}25;">
                ${cat.emoji}
              </div>
              <span style="font-size: 0.72rem; font-weight: 500; color: var(--stone-400);">No photo added yet</span>
            </div>
            <div class="mobile-empty-icon" style="color: ${cat.color};">
              <i data-lucide="${cat.icon || 'map-pin'}" style="width: 28px; height: 28px;"></i>
            </div>
          </div>
        `}

        <!-- Type of spot -->
        <div class="card-badge-top-left" style="background-color: ${cat.bgLight}; color: ${cat.textDark}; border: 1px solid ${cat.color}35;">
          <span>${cat.emoji}</span>
          <span>${cat.label}</span>
        </div>

        <!-- Rating / Status -->
        ${badgeTopRight}
      </div>

      <!-- Card Details Body -->
      <div class="card-body">
        
        <div style="display: flex; flex-direction: column; gap: 0.35rem; width: 100%;">
          <!-- Place name & Status/Date tag -->
          <div class="card-title-row">
            <h3 class="card-title">
              ${escapeHtml(place.name)}
            </h3>

            <!-- Mobile Rating at top right -->
            ${isVisited ? `
              <div class="mobile-card-rating">
                <span style="color: #f59e0b; font-weight: 700;">★</span>
                <span style="font-weight: 700; color: var(--stone-800);">${stars || 5}</span>
              </div>
            ` : ''}

            <div class="desktop-status-chip">
              ${isVisited ? (place.visitDate ? `
                <span class="card-status-chip chip-date">
                  <i data-lucide="calendar"></i>
                  <span>${escapeHtml(formatVisitDate(place.visitDate))}</span>
                </span>
              ` : '') : `
                <span class="card-status-chip chip-saw-on-way" 
                      onclick="event.stopPropagation(); window.editPlace('${place.id}');"
                      title="Saw on the way — click to edit">
                  <i data-lucide="eye"></i>
                  <span>Saw on the way</span>
                </span>
              `}
            </div>
          </div>

          <!-- Location (Address, City, Country) -->
          <div class="card-location-row">
            <div class="card-location-text">
              <i data-lucide="map-pin" class="card-location-icon"></i>
              <span class="card-location-label" title="${escapeHtml((place.address ? place.address + ', ' : '') + place.city + ', ' + place.country)}">
                <span class="mobile-location-city">${escapeHtml(place.city || place.country || '')}</span>
                <span class="desktop-location-full">${place.address ? `${escapeHtml(place.address)}, ` : ''}${escapeHtml(place.city)}, ${escapeHtml(place.country)}</span>
              </span>
            </div>
          </div>

          <!-- Mobile Tags Row: Category Tag + Visited Indicator -->
          <div class="mobile-card-tags-row">
            <span class="mobile-cat-pill" style="background-color: ${cat.bgLight}; color: ${cat.textDark};">
              <i data-lucide="${cat.icon || 'map-pin'}" style="width: 12px; height: 12px;"></i>
              <span>${escapeHtml(cat.label)}</span>
            </span>
            ${isVisited ? `
              <span class="mobile-visited-pill">
                <i data-lucide="check" style="width: 12px; height: 12px;"></i>
                <span>Visited</span>
              </span>
            ` : `
              <span class="mobile-saw-pill">
                <i data-lucide="eye" style="width: 12px; height: 12px;"></i>
                <span>Saw on way</span>
              </span>
            `}
          </div>

          <!-- Note & personal memory -->
          ${place.notes ? `
            <p class="card-notes desktop-only-notes">
              "${escapeHtml(place.notes)}"
            </p>
          ` : ''}
        </div>

        <!-- Action Bar: Google maps link & Card Actions -->
        <div class="card-footer desktop-only-footer">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            ${getPlaceMapUrl(place) ? `
              <a 
                href="${escapeHtml(getPlaceMapUrl(place))}" 
                target="_blank" 
                rel="noopener noreferrer" 
                class="card-footer-btn"
                style="background-color: var(--brand-100); color: var(--brand-700); text-decoration: none;"
                title="Open Google maps link"
              >
                <i data-lucide="map-pin" style="width: 13px; height: 13px;"></i>
                <span>Google maps</span>
              </a>
            ` : ''}
          </div>

          <div style="display: flex; align-items: center; gap: 0.35rem;">
            <!-- Share spot -->
            <button 
              onclick="window.shareSinglePlace('${place.id}')" 
              class="card-action-btn"
              title="Share this spot"
            >
              <i data-lucide="send" style="width: 14px; height: 14px; color: var(--brand-600);"></i>
            </button>

            ${!state.isReadOnly ? `
              <!-- 3-Dot More Menu (Edit & Delete) -->
              <div class="card-menu-wrapper">
                <button 
                  type="button" 
                  onclick="window.toggleCardMenu('${place.id}', event)" 
                  class="card-action-btn"
                  title="More options"
                  aria-haspopup="true"
                  id="menuBtn-${place.id}"
                >
                  <i data-lucide="more-vertical" style="width: 15px; height: 15px; color: var(--stone-600);"></i>
                </button>

                <div id="cardMenu-${place.id}" class="card-menu-dropdown hidden">
                  <button 
                    type="button" 
                    class="card-menu-item"
                    onclick="window.editPlace('${place.id}'); window.closeAllCardMenus();"
                  >
                    <i data-lucide="pencil" style="width: 14px; height: 14px; color: var(--stone-600);"></i>
                    <span>Edit place</span>
                  </button>
                  <button 
                    type="button" 
                    class="card-menu-item"
                    onclick="window.quickChangePhoto('${place.id}'); window.closeAllCardMenus();"
                  >
                    <i data-lucide="camera" style="width: 14px; height: 14px; color: var(--brand-600);"></i>
                    <span>Change / upload photo</span>
                  </button>
                  ${!isVisited ? `
                    <button 
                      type="button" 
                      class="card-menu-item"
                      style="color: var(--brand-700); font-weight: 600;"
                      onclick="window.editPlaceWithVisited('${place.id}', true); window.closeAllCardMenus();"
                    >
                      <i data-lucide="check-circle-2" style="width: 14px; height: 14px; color: var(--brand-600);"></i>
                      <span>Mark as visited & rate</span>
                    </button>
                  ` : `
                    <button 
                      type="button" 
                      class="card-menu-item"
                      onclick="window.quickToggleSawOnWay('${place.id}'); window.closeAllCardMenus();"
                    >
                      <i data-lucide="eye" style="width: 14px; height: 14px; color: #d97706;"></i>
                      <span>Mark as saw on way</span>
                    </button>
                  `}
                  <button 
                    type="button" 
                    class="card-menu-item text-danger"
                    onclick="window.deletePlace('${place.id}'); window.closeAllCardMenus();"
                  >
                    <i data-lucide="trash-2" style="width: 14px; height: 14px; color: #ef4444;"></i>
                    <span>Delete place</span>
                  </button>
                </div>
              </div>
            ` : ''}
          </div>
        </div>

      </div>
    `;

    // Mobile Card Tap: Always open Place Details page first (never jump straight to Edit)
    card.addEventListener('click', (e) => {
      if (window.innerWidth <= 768 && !e.target.closest('button, a, select, input')) {
        window.openPlaceDetailPage(place.id);
      }
    });

    newCards.push(card);
    grid.appendChild(card);
  });

  if (window.lucide) {
    lucide.createIcons();
  }

  // 2. Play FLIP animation: Invert & Play
  if (firstPositions.size > 0) {
    newCards.forEach(card => {
      const id = card.getAttribute('data-id');
      const firstRect = firstPositions.get(id);
      if (firstRect) {
        const lastRect = card.getBoundingClientRect();
        const deltaX = firstRect.left - lastRect.left;
        const deltaY = firstRect.top - lastRect.top;

        if (Math.abs(deltaX) > 0.5 || Math.abs(deltaY) > 0.5) {
          // Invert: position at old coords instantly
          card.style.transform = `translate(${deltaX}px, ${deltaY}px)`;
          card.style.transition = 'none';

          // Play: animate smoothly to new slot
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              card.classList.add('flip-animating');
              card.style.transform = '';
              setTimeout(() => {
                card.classList.remove('flip-animating');
              }, 320);
            });
          });
        }
      } else {
        // Entering card fades & scales in smoothly
        card.classList.add('card-enter');
        setTimeout(() => card.classList.remove('card-enter'), 320);
      }
    });
  }
}

function getPlaceholderPhoto(category) {
  return '';
}

// ========================================================
// GLOBAL ACTIONS & EVENT HANDLERS
// ========================================================
function setupEventListeners() {
  // Search input
  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');

  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    clearSearchBtn.classList.toggle('hidden', state.searchQuery === '');
    renderApp();
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    state.searchQuery = '';
    clearSearchBtn.classList.add('hidden');
    renderApp();
  });

  // Level 1: City Dropdown Selector
  const citySelect = document.getElementById('citySelect');
  if (citySelect) {
    citySelect.addEventListener('change', (e) => {
      state.selectedCity = e.target.value;
      renderApp();
    });
  }

  // Level 2: Category filter buttons
  document.querySelectorAll('#categoryFilters .category-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.selectedCategory = btn.getAttribute('data-category');
      renderApp();
    });
  });

  // Highly Recommended filter toggle (if present)
  const favBtn = document.getElementById('filterFavoritesBtn');
  if (favBtn) {
    favBtn.addEventListener('click', () => {
      state.mustVisitsOnly = !state.mustVisitsOnly;
      favBtn.classList.toggle('bg-amber-100', state.mustVisitsOnly);
      favBtn.classList.toggle('border-amber-400', state.mustVisitsOnly);
      favBtn.classList.toggle('text-amber-900', state.mustVisitsOnly);
      renderApp();
    });
  }

  // Listing Controls: Only Visited toggle filter
  const onlyVisitedToggle = document.getElementById('onlyVisitedToggle');
  if (onlyVisitedToggle) {
    onlyVisitedToggle.addEventListener('change', (e) => {
      state.onlyVisited = e.target.checked;
      const wrapper = onlyVisitedToggle.closest('.toggle-switch-wrapper');
      if (wrapper) wrapper.classList.toggle('active', state.onlyVisited);
      renderApp();
    });
  }

  // Listing Level 2: Sort dropdown
  document.getElementById('sortSelect').addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderApp();
  });

  // Fit bounds button on map header
  const fitBtn = document.getElementById('fitMapBoundsBtn');
  if (fitBtn) {
    fitBtn.addEventListener('click', () => {
      fitMapToMarkers();
    });
  }

  // Listing Level 1: Layout View Mode Toggles
  const viewSplitBtn = document.getElementById('viewSplitBtn');
  const viewGridBtn = document.getElementById('viewGridBtn');
  const viewMapBtn = document.getElementById('viewMapBtn');
  const contentLayout = document.getElementById('contentLayout');

  function updateLayoutMode(mode) {
    // In mobile view (<= 768px), remove split view; default to grid if split requested
    if (window.innerWidth <= 768 && mode === 'split') {
      mode = 'grid';
    }

    state.viewMode = mode;
    [viewSplitBtn, viewGridBtn, viewMapBtn].forEach(b => b && b.classList.remove('active'));

    contentLayout.classList.remove('layout-split', 'layout-grid-only', 'layout-map-only');

    if (mode === 'split') {
      if (viewSplitBtn) viewSplitBtn.classList.add('active');
      contentLayout.classList.add('layout-split');
    } else if (mode === 'grid') {
      if (viewGridBtn) viewGridBtn.classList.add('active');
      contentLayout.classList.add('layout-grid-only');
    } else if (mode === 'map') {
      if (viewMapBtn) viewMapBtn.classList.add('active');
      contentLayout.classList.add('layout-map-only');
    }

    if (map) {
      setTimeout(() => map.invalidateSize(), 200);
    }
  }
  window.updateLayoutMode = updateLayoutMode;

  window.addEventListener('resize', () => {
    if (window.innerWidth <= 768 && state.viewMode === 'split') {
      updateLayoutMode('grid');
    }
  });

  if (viewSplitBtn) viewSplitBtn.addEventListener('click', () => updateLayoutMode('split'));
  if (viewGridBtn) viewGridBtn.addEventListener('click', () => updateLayoutMode('grid'));
  if (viewMapBtn) viewMapBtn.addEventListener('click', () => updateLayoutMode('map'));

  // Place Modal Buttons
  document.getElementById('openAddPlaceModalBtn').addEventListener('click', () => openPlaceModal());
  const mobileFab = document.getElementById('mobileFloatingAddBtn');
  if (mobileFab) mobileFab.addEventListener('click', () => openPlaceModal());
  document.getElementById('emptyAddPlaceBtn').addEventListener('click', () => openPlaceModal());
  document.getElementById('closePlaceModalBtn').addEventListener('click', () => closePlaceModal());
  const mobileBackPlaceBtn = document.getElementById('mobileBackPlacePageBtn');
  if (mobileBackPlaceBtn) {
    mobileBackPlaceBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closePlaceModal();
    });
  }

  // Handle mobile hardware / swipe-back gesture to close the Add/Edit place page or Details page
  window.addEventListener('popstate', () => {
    const placeModal = document.getElementById('placeModal');
    const detailPage = document.getElementById('placeDetailPage');
    if (placeModal && !placeModal.classList.contains('hidden')) {
      closePlaceModal(true);
    } else if (detailPage && !detailPage.classList.contains('hidden')) {
      window.closePlaceDetailPage(true);
    }
  });

  // Mobile Place Details Page buttons
  const detailBackBtn = document.getElementById('placeDetailBackBtn');
  if (detailBackBtn) detailBackBtn.addEventListener('click', () => window.closePlaceDetailPage());
  const cancelPlaceBtn = document.getElementById('cancelPlaceModalBtn');
  if (cancelPlaceBtn) cancelPlaceBtn.addEventListener('click', () => closePlaceModal());

  // Mobile Filter Drawer Toggle
  const mobileFilterBtn = document.getElementById('mobileFilterBtn');
  const filterOptionsWrapper = document.getElementById('filterOptionsWrapper');
  if (mobileFilterBtn && filterOptionsWrapper) {
    mobileFilterBtn.addEventListener('click', () => {
      filterOptionsWrapper.classList.toggle('mobile-open');
      mobileFilterBtn.classList.toggle('active', filterOptionsWrapper.classList.contains('mobile-open'));
    });
  }

  // Visit Status Checkbox
  const visitedCheckbox = document.getElementById('formVisitedCheckbox');
  if (visitedCheckbox) {
    visitedCheckbox.addEventListener('change', (e) => {
      setVisitStatus(e.target.checked);
    });
  }

  // Form submit
  document.getElementById('placeForm').addEventListener('submit', handlePlaceFormSubmit);

  // Star Rating Widget Listeners
  document.querySelectorAll('.star-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const star = parseInt(btn.dataset.star, 10);
      setStarRating(star, false);
    });
    btn.addEventListener('mouseenter', () => {
      const star = parseInt(btn.dataset.star, 10);
      setStarRating(star, true);
    });
  });

  const starRow = document.getElementById('starButtonsRow');
  if (starRow) {
    let isPointerDragging = false;

    starRow.addEventListener('pointerdown', (e) => {
      isPointerDragging = true;
      try { starRow.setPointerCapture?.(e.pointerId); } catch(err) {}
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.star-btn');
      if (target) {
        setStarRating(parseInt(target.dataset.star, 10), false);
      }
    });

    starRow.addEventListener('pointermove', (e) => {
      if (!isPointerDragging) return;
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.star-btn');
      if (target) {
        setStarRating(parseInt(target.dataset.star, 10), false);
      }
    });

    const stopStarDrag = (e) => {
      if (isPointerDragging) {
        isPointerDragging = false;
        try { starRow.releasePointerCapture?.(e.pointerId); } catch(err) {}
      }
    };

    starRow.addEventListener('pointerup', stopStarDrag);
    starRow.addEventListener('pointercancel', stopStarDrag);

    starRow.addEventListener('mouseleave', () => {
      if (isPointerDragging) return;
      const current = parseInt(document.getElementById('formRatingStars').value || '0', 10);
      document.querySelectorAll('.star-btn').forEach(btn => btn.classList.remove('hovered'));
      setStarRating(current || null, false);
    });
  }

  // Google Maps URL Autofill & Cancel / Clear Listener
  const mapUrlInput = document.getElementById('formMapUrl');
  const clearMapUrlBtn = document.getElementById('clearMapUrlBtn');

  function updateClearMapBtn() {
    if (clearMapUrlBtn && mapUrlInput) {
      clearMapUrlBtn.classList.toggle('hidden', mapUrlInput.value.trim().length === 0);
    }
  }

  function syncAutoMapUrlFromName() {
    const mapInp = document.getElementById('formMapUrl');
    const clrBtn = document.getElementById('clearMapUrlBtn');
    if (!mapInp) return;
    if (mapInp.dataset.manualCleared === 'true') return;
    if (mapInp.value.trim() && mapInp.dataset.autogenerated !== 'true') return;

    const nameVal = (document.getElementById('formName')?.value || '').trim();
    const cityVal = (document.getElementById('formCity')?.value || '').trim();
    if (nameVal) {
      mapInp.value = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(nameVal + (cityVal ? ', ' + cityVal : ''))}`;
      mapInp.dataset.autogenerated = 'true';
      if (clrBtn) clrBtn.classList.remove('hidden');
    } else if (mapInp.dataset.autogenerated === 'true') {
      mapInp.value = '';
      mapInp.dataset.autogenerated = 'false';
      if (clrBtn) clrBtn.classList.add('hidden');
    }
  }

  const nameInputEl = document.getElementById('formName');
  if (nameInputEl) nameInputEl.addEventListener('input', syncAutoMapUrlFromName);
  const cityInputEl = document.getElementById('formCity');
  if (cityInputEl) cityInputEl.addEventListener('input', syncAutoMapUrlFromName);

  if (mapUrlInput) {
    mapUrlInput.addEventListener('input', () => {
      mapUrlInput.dataset.autogenerated = 'false';
      mapUrlInput.dataset.manualCleared = 'false';
      updateClearMapBtn();
      handleMapUrlAutofill();
    });
    mapUrlInput.addEventListener('paste', () => {
      mapUrlInput.dataset.autogenerated = 'false';
      mapUrlInput.dataset.manualCleared = 'false';
      setTimeout(() => {
        updateClearMapBtn();
        handleMapUrlAutofill();
      }, 80);
    });
  }

  if (clearMapUrlBtn) {
    clearMapUrlBtn.addEventListener('click', () => {
      if (mapUrlInput) {
        mapUrlInput.value = '';
        mapUrlInput.dataset.autogenerated = 'false';
        mapUrlInput.dataset.manualCleared = 'true';
        mapUrlInput.focus();
      }
      clearMapUrlBtn.classList.add('hidden');
      const indicator = document.getElementById('mapAutofillIndicator');
      if (indicator) indicator.classList.add('hidden');
    });
  }

  ['formName', 'formCity', 'formAddress', 'formCountry'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', function() {
        this.dataset.autofilled = 'false';
      });
    }
  });

  // Photo Upload & Preview Listeners (with Native Mobile Camera & Gallery support)
  async function handlePhotoFileSelection(file, isCamera = false) {
    if (!file) return;
    try {
      const dataUrl = await compressAndResizeImage(file);
      setPhotoPreview(dataUrl, 'manual');
      const urlInp = document.getElementById('formPhotoUrlInput');
      if (urlInp) urlInp.value = '';
      if (navigator.vibrate) {
        try { navigator.vibrate([20]); } catch (e) {}
      }
      showToast(isCamera ? '📸 Photo captured with camera!' : '🖼️ Photo selected from gallery!');
    } catch (err) {
      console.error('Failed to process image:', err);
      showToast('Could not load image. Please try another photo.');
    }
  }

  const photoFileInput = document.getElementById('formPhotoFile');
  if (photoFileInput) {
    photoFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handlePhotoFileSelection(file, false);
    });
  }

  const formCameraFile = document.getElementById('formCameraFile');
  if (formCameraFile) {
    formCameraFile.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handlePhotoFileSelection(file, true);
    });
  }

  const formGalleryFile = document.getElementById('formGalleryFile');
  if (formGalleryFile) {
    formGalleryFile.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handlePhotoFileSelection(file, false);
    });
  }

  // Mobile-only direct triggers in modal
  const mobileCameraBtn = document.getElementById('mobileCameraBtn');
  if (mobileCameraBtn) {
    mobileCameraBtn.addEventListener('click', () => {
      if (formCameraFile) {
        formCameraFile.value = '';
        formCameraFile.click();
      }
    });
  }

  const mobileGalleryBtn = document.getElementById('mobileGalleryBtn');
  if (mobileGalleryBtn) {
    mobileGalleryBtn.addEventListener('click', () => {
      if (formGalleryFile) {
        formGalleryFile.value = '';
        formGalleryFile.click();
      }
    });
  }

  const prompt = document.getElementById('photoUploadPrompt');
  if (prompt) {
    prompt.addEventListener('click', () => {
      if (window.innerWidth <= 768) {
        window.openMobilePhotoSheet('modal');
      } else if (photoFileInput) {
        photoFileInput.click();
      }
    });
    prompt.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (window.innerWidth <= 768) {
          window.openMobilePhotoSheet('modal');
        } else if (photoFileInput) {
          photoFileInput.click();
        }
      }
    });
  }

  function triggerModalPhotoChange() {
    if (window.innerWidth <= 768) {
      window.openMobilePhotoSheet('modal');
    } else if (photoFileInput) {
      photoFileInput.value = '';
      photoFileInput.click();
    }
  }

  const changeBtn = document.getElementById('changePhotoBtn');
  if (changeBtn) {
    changeBtn.addEventListener('click', triggerModalPhotoChange);
  }

  const replaceWithMobileBtn = document.getElementById('replaceWithMobileBtn');
  if (replaceWithMobileBtn) {
    replaceWithMobileBtn.addEventListener('click', triggerModalPhotoChange);
  }

  const replaceManualPhotoBtn = document.getElementById('replaceManualPhotoBtn');
  if (replaceManualPhotoBtn) {
    replaceManualPhotoBtn.addEventListener('click', triggerModalPhotoChange);
  }

  const removeBtn = document.getElementById('removePhotoBtn');
  if (removeBtn) {
    removeBtn.addEventListener('click', () => {
      setPhotoPreview(null);
      const urlInp = document.getElementById('formPhotoUrlInput');
      if (urlInp) urlInp.value = '';
      if (photoFileInput) photoFileInput.value = '';
      if (formCameraFile) formCameraFile.value = '';
      if (formGalleryFile) formGalleryFile.value = '';
    });
  }

  // Quick Photo Inputs (for direct card 3-dot menu or quick change)
  async function handleQuickPhotoSelection(file, isCamera = false) {
    if (!file || !state.targetPhotoPlaceId) return;
    try {
      const dataUrl = await compressAndResizeImage(file);
      const place = state.places.find(p => p.id === state.targetPhotoPlaceId);
      if (place) {
        place.photoUrl = dataUrl;
        place.photoSource = 'manual';
        place.updatedAt = Date.now();
        savePlacesToStorage(true);
        upsertPlaceToSupabase(place);
        renderApp();
        if (navigator.vibrate) {
          try { navigator.vibrate([20]); } catch (e) {}
        }
        showToast(isCamera ? `📸 Photo captured for "${place.name}"!` : `🖼️ Photo updated for "${place.name}"!`);
      }
    } catch (err) {
      console.error('Failed to process image:', err);
      showToast('Could not load image. Please try another photo.');
    } finally {
      state.targetPhotoPlaceId = null;
    }
  }

  const quickPhotoInput = document.getElementById('quickPhotoInput');
  if (quickPhotoInput) {
    quickPhotoInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleQuickPhotoSelection(file, false);
      quickPhotoInput.value = '';
    });
  }

  const quickCameraInput = document.getElementById('quickCameraInput');
  if (quickCameraInput) {
    quickCameraInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleQuickPhotoSelection(file, true);
      quickCameraInput.value = '';
    });
  }

  const quickGalleryInput = document.getElementById('quickGalleryInput');
  if (quickGalleryInput) {
    quickGalleryInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleQuickPhotoSelection(file, false);
      quickGalleryInput.value = '';
    });
  }

  // Mobile Photo Action Sheet Button Listeners
  const sheetCamBtn = document.getElementById('mobileSheetCameraBtn');
  if (sheetCamBtn) {
    sheetCamBtn.addEventListener('click', () => {
      const target = window.mobilePhotoSheetTarget;
      window.closeMobilePhotoSheet();
      if (target === 'modal') {
        const camInput = document.getElementById('formCameraFile');
        if (camInput) { camInput.value = ''; camInput.click(); }
      } else if (target) {
        state.targetPhotoPlaceId = target;
        const quickCam = document.getElementById('quickCameraInput');
        if (quickCam) { quickCam.value = ''; quickCam.click(); }
      }
    });
  }

  const sheetGalBtn = document.getElementById('mobileSheetGalleryBtn');
  if (sheetGalBtn) {
    sheetGalBtn.addEventListener('click', () => {
      const target = window.mobilePhotoSheetTarget;
      window.closeMobilePhotoSheet();
      if (target === 'modal') {
        const galInput = document.getElementById('formGalleryFile');
        if (galInput) { galInput.value = ''; galInput.click(); }
      } else if (target) {
        state.targetPhotoPlaceId = target;
        const quickGal = document.getElementById('quickGalleryInput');
        if (quickGal) { quickGal.value = ''; quickGal.click(); }
      }
    });
  }

  const sheetCancelBtn = document.getElementById('mobileSheetCancelBtn');
  if (sheetCancelBtn) {
    sheetCancelBtn.addEventListener('click', () => {
      window.closeMobilePhotoSheet();
    });
  }

  const sheetBackdrop = document.getElementById('mobilePhotoActionSheet');
  if (sheetBackdrop) {
    sheetBackdrop.addEventListener('click', (e) => {
      if (e.target === sheetBackdrop) {
        window.closeMobilePhotoSheet();
      }
    });
  }

  const toggleUrlBtn = document.getElementById('toggleUrlPhotoBtn');
  const urlWrapper = document.getElementById('urlPhotoInputWrapper');
  const urlInp = document.getElementById('formPhotoUrlInput');
  if (toggleUrlBtn && urlWrapper) {
    toggleUrlBtn.addEventListener('click', () => {
      urlWrapper.classList.toggle('hidden');
      if (!urlWrapper.classList.contains('hidden') && urlInp) {
        urlInp.focus();
      }
    });
  }
  if (urlInp) {
    urlInp.addEventListener('input', () => {
      const val = urlInp.value.trim();
      if (val) {
        setPhotoPreview(val, 'manual');
      }
    });
  }

  // Modal Place Search & Autocomplete Listeners
  const modalSearchInput = document.getElementById('modalPlaceSearchInput');
  const modalSearchResults = document.getElementById('modalSearchResults');
  const modalClearBtn = document.getElementById('clearModalSearchBtn');
  const searchSpinner = document.getElementById('modalSearchSpinner');
  const toggleMapsUrlBtn = document.getElementById('toggleMapsUrlBtn');
  const closeMapsUrlBtn = document.getElementById('closeMapsUrlBtn');
  const mapsUrlWrapper = document.getElementById('mapsUrlWrapper');
  const clearSelectedPlaceBtn = document.getElementById('clearSelectedPlaceBtn');

  if (toggleMapsUrlBtn && mapsUrlWrapper) {
    toggleMapsUrlBtn.addEventListener('click', () => {
      mapsUrlWrapper.classList.toggle('hidden');
      if (!mapsUrlWrapper.classList.contains('hidden')) {
        const inp = document.getElementById('formMapUrl');
        if (inp) inp.focus();
      }
    });
  }

  if (closeMapsUrlBtn && mapsUrlWrapper) {
    closeMapsUrlBtn.addEventListener('click', () => {
      mapsUrlWrapper.classList.add('hidden');
    });
  }

  if (clearSelectedPlaceBtn) {
    clearSelectedPlaceBtn.addEventListener('click', () => {
      const chipContainer = document.getElementById('selectedPlaceChipContainer');
      if (chipContainer) chipContainer.classList.add('hidden');
      if (modalSearchInput) {
        modalSearchInput.value = '';
        modalSearchInput.focus();
      }
    });
  }

  if (modalClearBtn) {
    modalClearBtn.addEventListener('click', () => {
      if (modalSearchInput) {
        modalSearchInput.value = '';
        modalSearchInput.focus();
      }
      modalClearBtn.classList.add('hidden');
      if (modalSearchResults) {
        modalSearchResults.classList.add('hidden');
        modalSearchResults.innerHTML = '';
      }
    });
  }

  if (modalSearchInput) {
    function checkAndHandlePastedMapUrl(rawVal) {
      const val = (rawVal || '').trim();
      if (val.includes('google.com/maps') || val.includes('goo.gl') || val.includes('maps.app.goo.gl')) {
        const mapUrlInp = document.getElementById('formMapUrl');
        if (mapUrlInp) {
          mapUrlInp.value = val;
          mapUrlInp.dataset.autogenerated = 'false';
          mapUrlInp.dataset.manualCleared = 'false';
          if (typeof updateClearMapBtn === 'function') updateClearMapBtn();
          handleMapUrlAutofill();
        }
        const mapsWrap = document.getElementById('mapsUrlWrapper');
        if (mapsWrap) mapsWrap.classList.remove('hidden');
        modalSearchInput.value = '';
        if (modalClearBtn) modalClearBtn.classList.add('hidden');
        if (modalSearchResults) {
          modalSearchResults.classList.add('hidden');
          modalSearchResults.innerHTML = '';
        }
        if (searchSpinner) searchSpinner.classList.add('hidden');
        showToast('📍 Google Maps link detected! Auto-detecting place & pin...');
        return true;
      }
      return false;
    }

    async function runModalPlaceSearchNow(val) {
      const reqId = ++searchRequestId;
      if (searchSpinner) searchSpinner.classList.remove('hidden');
      try {
        const results = await searchPlacesOnline(val);
        if (reqId !== searchRequestId) return;
        renderPlaceSearchResults(results, val);
      } catch (err) {
        if (reqId !== searchRequestId) return;
        console.error('Search error:', err);
        renderPlaceSearchResults([], val);
      } finally {
        if (reqId === searchRequestId && searchSpinner) {
          searchSpinner.classList.add('hidden');
        }
      }
    }

    function handleModalSearchValueChange(immediate = false) {
      const val = modalSearchInput.value.trim();
      if (checkAndHandlePastedMapUrl(val)) return;

      if (modalClearBtn) {
        modalClearBtn.classList.toggle('hidden', val.length === 0);
      }

      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);

      if (val.length < 2) {
        searchRequestId++;
        if (modalSearchResults) {
          modalSearchResults.classList.add('hidden');
          modalSearchResults.innerHTML = '';
        }
        if (searchSpinner) searchSpinner.classList.add('hidden');
        return;
      }

      if (immediate) {
        runModalPlaceSearchNow(val);
        return;
      }

      if (searchSpinner) searchSpinner.classList.remove('hidden');
      searchDebounceTimer = setTimeout(() => {
        runModalPlaceSearchNow(val);
      }, 260);
    }

    modalSearchInput.addEventListener('paste', (e) => {
      const pasted = (e.clipboardData || window.clipboardData)?.getData('text') || '';
      if (checkAndHandlePastedMapUrl(pasted)) {
        e.preventDefault();
      } else {
        setTimeout(() => {
          if (!checkAndHandlePastedMapUrl(modalSearchInput.value)) {
            handleModalSearchValueChange(true);
          }
        }, 40);
      }
    });

    modalSearchInput.addEventListener('input', () => handleModalSearchValueChange(false));
    modalSearchInput.addEventListener('compositionend', () => handleModalSearchValueChange(false));
    modalSearchInput.addEventListener('search', () => handleModalSearchValueChange(true));

    modalSearchInput.addEventListener('focus', () => {
      const val = modalSearchInput.value.trim();
      if (val.length >= 2 && modalSearchResults && modalSearchResults.children.length > 0) {
        modalSearchResults.classList.remove('hidden');
      }
      if (window.matchMedia('(max-width: 768px)').matches) {
        setTimeout(() => {
          const searchBox = modalSearchInput.closest('.place-search-box');
          const formBody = document.querySelector('#placeModal .modal-form-body');
          if (searchBox && formBody) {
            const topOffset = Math.max(0, searchBox.offsetTop - formBody.offsetTop - 8);
            formBody.scrollTo({ top: topOffset, behavior: 'smooth' });
          }
        }, 150);
      }
    });

    modalSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (modalSearchResults) modalSearchResults.classList.add('hidden');
      } else if (e.key === 'Enter') {
        // Prevent parent #placeForm from submitting & failing required-field validation on mobile keyboards
        e.preventDefault();
        e.stopPropagation();
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        const val = modalSearchInput.value.trim();
        if (val.length >= 2) {
          if (modalSearchResults && !modalSearchResults.classList.contains('hidden') && currentSearchQuery === val) {
            modalSearchInput.blur();
          } else {
            runModalPlaceSearchNow(val).then(() => {
              if (window.matchMedia('(max-width: 768px)').matches) {
                modalSearchInput.blur();
              }
            });
          }
        }
      }
    });
  }

  document.addEventListener('click', (e) => {
    if (modalSearchResults && !modalSearchResults.classList.contains('hidden')) {
      if (!e.target.closest('.place-search-box')) {
        modalSearchResults.classList.add('hidden');
      }
    }
  });

  // Share Guide Buttons
  document.getElementById('shareGuideBtn').addEventListener('click', () => openShareModal());
  document.getElementById('closeShareModalBtn').addEventListener('click', () => closeShareModal());
  document.getElementById('copyShareTextBtn').addEventListener('click', handleCopyShareText);
  const copyWebBtn = document.getElementById('copyWebLinkBtn');
  if (copyWebBtn) copyWebBtn.addEventListener('click', handleCopyWebLink);
  document.getElementById('openWhatsAppBtn').addEventListener('click', handleOpenWhatsApp);
  document.getElementById('printGuideBtn').addEventListener('click', () => window.print());
  document.getElementById('shareScopeSelect').addEventListener('change', updateSharePreview);

  // Sync Devices Modal Listeners
  const syncBtn = document.getElementById('syncDevicesBtn');
  if (syncBtn) syncBtn.addEventListener('click', () => openSyncModal());
  const closeSyncBtn = document.getElementById('closeSyncModalBtn');
  if (closeSyncBtn) closeSyncBtn.addEventListener('click', () => closeSyncModal());

  const copySyncPairBtn = document.getElementById('copySyncPairUrlBtn');
  if (copySyncPairBtn) {
    copySyncPairBtn.addEventListener('click', () => {
      const input = document.getElementById('syncPairUrlInput');
      if (input && input.value) {
        navigator.clipboard.writeText(input.value).then(() => {
          const lbl = document.getElementById('copySyncPairBtnLabel');
          if (lbl) lbl.textContent = 'Copied!';
          showToast('🔗 Pairing link copied! Send to your phone via WhatsApp or AirDrop.');
          setTimeout(() => { if (lbl) lbl.textContent = 'Copy link'; }, 2500);
        }).catch(() => {
          showToast('Please select and copy the link manually.');
        });
      }
    });
  }

  const manualSyncBtn = document.getElementById('manualSyncBtn');
  if (manualSyncBtn) {
    manualSyncBtn.addEventListener('click', async () => {
      showToast('🔄 Syncing spots now...');
      await pushToSync();
      await pullFromSync(false);
      showToast('✔ Sync completed!');
    });
  }

  const connectSyncCodeBtn = document.getElementById('connectSyncCodeBtn');
  if (connectSyncCodeBtn) {
    connectSyncCodeBtn.addEventListener('click', async () => {
      const codeInput = document.getElementById('syncCodeInput');
      const val = (codeInput?.value || '').trim();
      if (!val) {
        showToast('Please enter a pairing code');
        return;
      }
      let targetUri = val;
      if (!val.startsWith('http')) {
        targetUri = `https://api.jsonstorage.net/v1/json/${val.replace(/_/g, '/')}`;
      }
      syncState.vaultUri = targetUri;
      syncState.vaultCode = val.split('/').pop().substring(0, 8).toUpperCase();
      syncState.isLocal = false;
      saveSyncVault();
      showToast('✨ Connected to vault! Pulling spots...');
      await pullFromSync(false);
      closeSyncModal();
    });
  }

  // Close modals on clicking backdrop outside dialog
  [document.getElementById('placeModal'), document.getElementById('shareModal'), document.getElementById('syncModal')].forEach(modal => {
    if (!modal) return;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        if (modal.id === 'placeModal') closePlaceModal();
        if (modal.id === 'shareModal') closeShareModal();
        if (modal.id === 'syncModal') closeSyncModal();
      }
    });
  });

  // Close card 3-dot dropdowns when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.card-menu-wrapper')) {
      window.closeAllCardMenus();
    }
  });

  // Close modals and dropdowns on Escape key
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const placeModal = document.getElementById('placeModal');
      const shareModal = document.getElementById('shareModal');
      const syncModal = document.getElementById('syncModal');
      if (placeModal && !placeModal.classList.contains('hidden')) {
        closePlaceModal();
      } else if (shareModal && !shareModal.classList.contains('hidden')) {
        closeShareModal();
      } else if (syncModal && !syncModal.classList.contains('hidden')) {
        closeSyncModal();
      } else {
        window.closeAllCardMenus();
      }
    }
  });
}

// ========================================================
// 7. SKELETON LOADING WITH PALE BLUE-WHITE WATER SHIMMER
// ========================================================
function showSkeletonLoading(count = 4) {
  const grid = document.getElementById('placesGrid');
  if (!grid) return;

  let html = '';
  for (let i = 0; i < count; i++) {
    html += `
      <div class="skeleton-card">
        <div class="skeleton-image skeleton-shimmer"></div>
        <div class="skeleton-body">
          <div class="skeleton-line skeleton-title skeleton-shimmer"></div>
          <div class="skeleton-line skeleton-sub skeleton-shimmer"></div>
          <div class="skeleton-chips-row">
            <div class="skeleton-chip skeleton-shimmer"></div>
            <div class="skeleton-chip skeleton-shimmer" style="width: 50px;"></div>
          </div>
        </div>
      </div>
    `;
  }
  grid.innerHTML = html;
}

// ========================================================
// 4. PULL TO REFRESH WITH FLUID WAVE
// ========================================================
function initPullToRefresh() {
  const cardsPanel = document.getElementById('cardsPanel');
  const container = document.getElementById('pullToRefreshContainer');
  const content = document.getElementById('pullToRefreshContent');
  const path = document.getElementById('pullToRefreshWavePath');
  const indicator = document.getElementById('pullToRefreshIndicator');
  const textEl = document.getElementById('pullToRefreshText');

  if (!cardsPanel || !container || !content || !path || !indicator) return;

  let startY = 0;
  let isPulling = false;
  let currentPull = 0;
  let isRefreshing = false;

  const PULL_THRESHOLD = 52;
  const MAX_PULL = 78;

  function onTouchStart(e) {
    if (isRefreshing) return;
    const scrollPos = cardsPanel.scrollTop || window.scrollY || 0;
    if (scrollPos <= 2) {
      startY = e.touches ? e.touches[0].clientY : e.clientY;
      isPulling = true;
      currentPull = 0;
    }
  }

  function onTouchMove(e) {
    if (!isPulling || isRefreshing) return;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const rawDelta = clientY - startY;

    if (rawDelta > 0) {
      currentPull = Math.min(MAX_PULL, rawDelta * 0.42);
      container.style.height = currentPull + 'px';
      content.style.height = currentPull + 'px';

      const waveHeight = currentPull * 1.5;
      path.setAttribute('d', `M0,0 Q500,${waveHeight} 1000,0 L1000,0 L0,0 Z`);

      indicator.style.opacity = Math.min(1, currentPull / 32);
      if (textEl) {
        textEl.textContent = currentPull >= PULL_THRESHOLD ? 'Release to refresh' : 'Pull to refresh';
      }

      if (e.cancelable && rawDelta > 10) {
        e.preventDefault();
      }
    } else {
      currentPull = 0;
      container.style.height = '0px';
      content.style.height = '0px';
    }
  }

  function onTouchEnd() {
    if (!isPulling) return;
    isPulling = false;

    if (currentPull >= PULL_THRESHOLD && !isRefreshing) {
      isRefreshing = true;
      container.classList.add('refreshing');
      container.style.height = '48px';
      content.style.height = '48px';
      path.setAttribute('d', 'M0,0 Q500,42 1000,0 L1000,0 L0,0 Z');
      if (textEl) textEl.textContent = 'Refreshing spots...';

      // Show skeleton shimmer placeholders briefly, then render fresh state
      showSkeletonLoading(4);

      setTimeout(() => {
        renderApp();
        isRefreshing = false;
        container.style.height = '0px';
        content.style.height = '0px';
        indicator.style.opacity = '0';
        setTimeout(() => {
          container.classList.remove('refreshing');
          path.setAttribute('d', 'M0,0 Q500,0 1000,0 L1000,0 L0,0 Z');
        }, 300);
      }, 700);
    } else {
      container.style.height = '0px';
      content.style.height = '0px';
      indicator.style.opacity = '0';
      setTimeout(() => {
        path.setAttribute('d', 'M0,0 Q500,0 1000,0 L1000,0 L0,0 Z');
      }, 200);
    }
  }

  cardsPanel.addEventListener('touchstart', onTouchStart, { passive: true });
  cardsPanel.addEventListener('touchmove', onTouchMove, { passive: false });
  cardsPanel.addEventListener('touchend', onTouchEnd, { passive: true });
  cardsPanel.addEventListener('touchcancel', onTouchEnd, { passive: true });
}

// ========================================================
// STICKY HEADER FILTER DOCKING ON SCROLL
// ========================================================
function initStickyHeaderFilterDocking() {
  const listingBar = document.getElementById('listingControlsBar');
  const listingSlot = document.getElementById('listingControlsSlot');
  const controlsLevels = document.getElementById('listingControlsLevels');
  const headerDockedSlot = document.getElementById('headerDockedControls');
  const header = document.querySelector('header');
  const searchInput = document.getElementById('searchInput');

  if (!listingBar || !listingSlot || !controlsLevels || !headerDockedSlot || !header) return;

  let isDocked = false;
  let ticking = false;

  // Responsive search placeholder: 'Search' when compact/docked, 'Search places, cities...' when wide/longer
  function updateSearchPlaceholder() {
    if (!searchInput) return;
    if (isDocked || (searchInput.offsetWidth > 0 && searchInput.offsetWidth < 220)) {
      searchInput.placeholder = 'Search';
    } else {
      searchInput.placeholder = 'Search places, cities...';
    }
  }

  function updateDockingState() {
    ticking = false;

    // Keep controls in page on mobile viewports (< 768px)
    if (window.innerWidth <= 768) {
      if (isDocked) {
        listingSlot.appendChild(controlsLevels);
        document.body.classList.remove('header-filters-docked');
        header.classList.remove('header-filters-docked');
        isDocked = false;
        updateSearchPlaceholder();
      }
      return;
    }

    const headerHeight = header.offsetHeight || 64;
    // Check against listingSlot (permanent placeholder) or listingBar
    const checkEl = isDocked ? listingSlot : listingBar;
    const rect = checkEl.getBoundingClientRect();

    // Trigger docking with a graceful delay: wait until in-page filter bar has scrolled past header into the cards section
    if (!isDocked && rect.bottom <= headerHeight - 15) {
      isDocked = true;
      document.body.classList.add('header-filters-docked');
      header.classList.add('header-filters-docked');
      if (searchInput) searchInput.placeholder = 'Search';
      controlsLevels.classList.add('docking-in-header');
      headerDockedSlot.appendChild(controlsLevels);
      setTimeout(() => controlsLevels.classList.remove('docking-in-header'), 450);
    } 
    // Trigger undocking when scrolling back down until the original slot is comfortably below the header
    else if (isDocked && rect.top > headerHeight + 15) {
      isDocked = false;
      document.body.classList.remove('header-filters-docked');
      header.classList.remove('header-filters-docked');
      // Transition placeholder back as search bar smoothly expands
      setTimeout(() => {
        if (!isDocked) updateSearchPlaceholder();
      }, 150);
      controlsLevels.classList.add('undocking-in-page');
      listingSlot.appendChild(controlsLevels);
      setTimeout(() => controlsLevels.classList.remove('undocking-in-page'), 450);
    }
  }

  window.addEventListener('scroll', () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(updateDockingState);
    }
  }, { passive: true });

  window.addEventListener('resize', () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(() => {
        updateDockingState();
        updateSearchPlaceholder();
      });
    }
  }, { passive: true });

  // Initial check on load
  updateDockingState();
  updateSearchPlaceholder();
}

// Center map on specific marker
window.centerOnMap = function(lat, lng, placeId) {
  if (!map) return;
  if (window.innerWidth <= 768) {
    if (window.updateLayoutMode) window.updateLayoutMode('map');
  } else if (state.viewMode === 'grid') {
    if (window.updateLayoutMode) window.updateLayoutMode('split');
  }
  map.setView([lat, lng], 16, { animate: true });
  const targetMarker = mapMarkers.find(m => {
    const pos = m.getLatLng();
    return Math.abs(pos.lat - lat) < 0.0001 && Math.abs(pos.lng - lng) < 0.0001;
  });
  if (targetMarker) {
    if (state.viewMode === 'map') {
      targetMarker.openPopup();
    } else {
      if (map) map.closePopup();
      document.querySelectorAll('.airbnb-pin-wrapper.active').forEach(p => p.classList.remove('active'));
      const pinEl = document.querySelector(`.airbnb-pin-wrapper[data-id="${placeId}"]`);
      if (pinEl) {
        pinEl.classList.add('active');
        setTimeout(() => pinEl.classList.remove('active'), 2500);
      }
    }
  }
  document.getElementById('mapPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

// ========================================================
// GOOGLE MAPS URL PARSER & AUTOFILL
// ========================================================
function parseGoogleMapsUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed.includes('google.com') && !trimmed.includes('goo.gl')) return null;

  let name = null;
  let city = null;
  let neighbourhood = null;
  let country = null;
  let lat = null;
  let lng = null;

  let rawPathQuery = null;

  // 1. Matches /place/Name/@lat,lng or /place/Name/
  const placeMatch = trimmed.match(/\/place\/([^/@?#]+)/);
  if (placeMatch) {
    rawPathQuery = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
  }

  // 2. Matches /search/Name/@lat,lng or /search/Name/
  if (!rawPathQuery) {
    const searchMatch = trimmed.match(/\/search\/([^/@?#]+)/);
    if (searchMatch) {
      rawPathQuery = decodeURIComponent(searchMatch[1].replace(/\+/g, ' ')).trim();
    }
  }

  // 3. Matches ?q=Name or &q=Name
  if (!rawPathQuery) {
    const qMatch = trimmed.match(/[?&]q=([^&#]+)/);
    if (qMatch) {
      rawPathQuery = decodeURIComponent(qMatch[1].replace(/\+/g, ' ')).trim();
    }
  }

  // 4. Coordinates @lat,lng
  const coordMatch = trimmed.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (coordMatch) {
    lat = parseFloat(coordMatch[1]);
    lng = parseFloat(coordMatch[2]);
  } else {
    const queryCoordMatch = trimmed.match(/[?&](?:ll|q)=(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (queryCoordMatch) {
      lat = parseFloat(queryCoordMatch[1]);
      lng = parseFloat(queryCoordMatch[2]);
    }
  }

  if (rawPathQuery) {
    // If rawPathQuery is just coordinates, ignore it as a name
    if (/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(rawPathQuery)) {
      rawPathQuery = null;
    }
  }

  if (rawPathQuery) {
    const parts = rawPathQuery.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length > 1) {
      name = parts[0];
      const rem = parts.slice(1);

      const knownCountries = new Set([
        'India', 'United States', 'USA', 'UK', 'United Kingdom', 'France', 'Italy', 
        'Japan', 'Thailand', 'Spain', 'Germany', 'Indonesia', 'Australia', 'Canada', 
        'Singapore', 'Netherlands', 'Switzerland', 'Portugal', 'Vietnam', 'Sri Lanka'
      ]);
      if (rem.length > 0 && knownCountries.has(rem[rem.length - 1])) {
        country = rem.pop();
      }

      // Check for state / postal code at the end (e.g. "Karnataka 581326", "Maharashtra 400050")
      if (rem.length > 0 && (/\b\d{5,6}\b/.test(rem[rem.length - 1]) || /^[A-Z]{2}\s+\d{5}/.test(rem[rem.length - 1]))) {
        const statePin = rem.pop();
        const pinMatch = statePin.match(/^([A-Za-z\s]+?)\s+\d{5,6}$/);
        const knownStates = new Set(['Karnataka', 'Maharashtra', 'Goa', 'Kerala', 'Tamil Nadu', 'Delhi', 'Rajasthan', 'Gujarat', 'Uttar Pradesh', 'Himachal Pradesh', 'Uttarakhand']);
        if (pinMatch && !knownStates.has(pinMatch[1].trim())) {
          city = pinMatch[1].trim();
        }
      }

      if (!city && rem.length > 0) {
        if (rem.length === 1) {
          city = rem[0];
        } else if (rem.length === 2) {
          neighbourhood = rem[0];
          city = rem[1];
        } else if (rem.length >= 3) {
          neighbourhood = rem[0];
          city = rem[rem.length - 1];
        }
      }
    } else {
      name = rawPathQuery;
      // Space-separated check against known cities in state.places and common destinations
      const existingCities = (typeof state !== 'undefined' && state.places) ? 
        Array.from(new Set(state.places.map(p => p.city).filter(Boolean))) : [];
      const commonCities = [
        'Gokarna', 'Goa', 'Mumbai', 'Bengaluru', 'Bangalore', 'Delhi', 'New Delhi', 
        'Pune', 'Jaipur', 'Udaipur', 'Kochi', 'Pondicherry', 'Hampi', 'Manali', 
        'Rishikesh', 'Varkala', 'Alleppey', 'Mysore', 'Chennai', 'Kolkata', 'Hyderabad', 
        'Tokyo', 'Kyoto', 'Paris', 'Rome', 'Bali', 'London', 'New York'
      ];
      const allCities = Array.from(new Set([...existingCities, ...commonCities]));

      for (const c of allCities) {
        const reg = new RegExp(`(?:\\s+|^)(${c})(?:\\s+India)?$`, 'i');
        const match = name.match(reg);
        if (match) {
          city = c;
          const cleanName = name.slice(0, match.index).trim();
          if (cleanName.length > 1) {
            name = cleanName;
          }
          break;
        }
      }
    }
  }

  return { name, city, neighbourhood, country, lat, lng };
}

// ========================================================
// MODAL PLACE SEARCH & AUTOCOMPLETE
// ========================================================
let searchDebounceTimer = null;
let currentSearchQuery = '';
let searchRequestId = 0;

function detectCategoryFromOsm(props) {
  if (!props) return null;
  const osmKey = (props.osm_key || props.class || '').toLowerCase();
  const osmVal = (props.osm_value || props.type || '').toLowerCase();

  if (['cafe', 'bar', 'pub', 'coffee_shop', 'bakery', 'restaurant', 'food', 'fast_food', 'food_court', 'ice_cream', 'biergarten'].includes(osmVal)) {
    return 'food';
  }
  if (['guest_house', 'hostel', 'chalet', 'apartment', 'camp_site', 'homestay', 'bed_and_breakfast'].includes(osmVal)) {
    return 'homestay';
  }
  if (['hotel', 'motel', 'resort'].includes(osmVal)) {
    return 'hotel';
  }
  if (['viewpoint', 'beach', 'park', 'nature_reserve', 'waterfall', 'peak', 'island', 'cliff', 'spring'].includes(osmVal) || osmKey === 'natural') {
    return 'gem';
  }
  if (['station', 'bus_station', 'aerodrome', 'ferry_terminal', 'airport', 'halt', 'tram_stop'].includes(osmVal) || osmKey === 'railway' || osmKey === 'aeroway') {
    return 'transport';
  }
  if (osmKey === 'tourism' || osmKey === 'historic' || ['attraction', 'museum', 'monument', 'temple', 'place_of_worship', 'theatre', 'arts_centre', 'archaeological_site', 'fort', 'castle', 'memorial'].includes(osmVal)) {
    return 'culture';
  }
  return null;
}

function getCategoryIconName(cat) {
  if (cat && CATEGORIES[cat] && CATEGORIES[cat].icon) {
    return CATEGORIES[cat].icon;
  }
  switch (cat) {
    case 'food': return 'utensils';
    case 'homestay': return 'home';
    case 'hotel': return 'building';
    case 'culture': return 'landmark';
    case 'gem': return 'sparkles';
    case 'transport': return 'bus';
    default: return 'map-pin';
  }
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function searchPlacesOnline(query) {
  if (!query || query.trim().length < 2) return [];
  const cleanQ = query.trim();

  // 1. Try Photon API (Fast, Free, Global POIs & Places) with mobile-safe timeout
  try {
    const data = await fetchJsonWithTimeout(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanQ)}&limit=6`,
      {},
      3500
    );
    if (data && data.features && data.features.length > 0) {
      const mapped = data.features.map(f => {
        const p = f.properties || {};
        const coords = f.geometry && f.geometry.coordinates ? f.geometry.coordinates : [0, 0];
        const name = p.name || p.street || cleanQ;
        const city = p.city || p.town || p.district || p.state || '';
        const country = p.country || '';
        const address = [p.street, p.district, p.city].filter(Boolean).join(', ');
        const cat = detectCategoryFromOsm(p);
        return {
          name,
          city,
          country,
          address,
          lat: coords[1],
          lng: coords[0],
          category: cat
        };
      }).filter(item => item.name && item.lat && item.lng);
      if (mapped.length > 0) return mapped;
    }
  } catch (err) {
    // Fall back to Nominatim
  }

  // 2. Fallback: Nominatim OpenStreetMap Search with timeout
  try {
    const items = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(cleanQ)}&limit=6&addressdetails=1`,
      { headers: { 'Accept': 'application/json' } },
      4500
    );
    if (Array.isArray(items) && items.length > 0) {
      const mapped = items.map(item => {
        const addr = item.address || {};
        const name = item.name || (item.display_name ? item.display_name.split(',')[0] : cleanQ);
        const city = addr.city || addr.town || addr.village || addr.suburb || addr.state_district || addr.state || '';
        const country = addr.country || '';
        const road = [addr.road, addr.suburb, addr.city || addr.town].filter(Boolean).join(', ');
        return {
          name,
          city,
          country,
          address: road || item.display_name || '',
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          category: detectCategoryFromOsm(item)
        };
      }).filter(item => item.name && !isNaN(item.lat) && !isNaN(item.lng));
      if (mapped.length > 0) return mapped;
    }
  } catch (e) {
    // Fall back to saved local places if offline
  }

  // 3. Offline fallback: match existing saved places
  const qLower = cleanQ.toLowerCase();
  return (state.places || [])
    .filter(p => (p.name && p.name.toLowerCase().includes(qLower)) || (p.city && p.city.toLowerCase().includes(qLower)))
    .slice(0, 5)
    .map(p => ({
      name: p.name,
      city: p.city || '',
      country: p.country || 'India',
      address: p.address || '',
      lat: p.lat,
      lng: p.lng,
      category: normalizeCategory(p.category)
    }));
}

function attachSearchRowSelectHandler(rowEl, onSelect) {
  let touchStartX = 0;
  let touchStartY = 0;
  let lastHandledAt = 0;

  function triggerOnce() {
    const now = Date.now();
    if (now - lastHandledAt < 350) return;
    lastHandledAt = now;
    const searchInp = document.getElementById('modalPlaceSearchInput');
    if (searchInp && document.activeElement === searchInp) {
      searchInp.blur();
    }
    onSelect();
  }

  rowEl.addEventListener('touchstart', (e) => {
    const t = e.touches && e.touches[0];
    if (t) {
      touchStartX = t.clientX;
      touchStartY = t.clientY;
    }
  }, { passive: true });

  rowEl.addEventListener('touchend', (e) => {
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    if (Math.abs(t.clientX - touchStartX) < 10 && Math.abs(t.clientY - touchStartY) < 10) {
      e.preventDefault();
      triggerOnce();
    }
  });

  rowEl.addEventListener('mousedown', (e) => {
    // Prevent input blur before click on desktop so dropdown never shifts away
    e.preventDefault();
  });

  rowEl.addEventListener('click', () => triggerOnce());
  rowEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerOnce();
    }
  });
}

function renderPlaceSearchResults(results, query) {
  const container = document.getElementById('modalSearchResults');
  if (!container) return;

  container.innerHTML = '';
  currentSearchQuery = query;

  if (results && results.length > 0) {
    results.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'search-result-item';
      row.tabIndex = 0;
      const icon = getCategoryIconName(item.category);
      const catLabel = item.category && CATEGORIES[item.category] ? CATEGORIES[item.category].label : item.category;
      const detail = [item.address, item.city, item.country].filter(Boolean).join(' • ');

      row.innerHTML = `
        <div class="search-item-icon-box">
          <i data-lucide="${icon}" style="width: 16px; height: 16px;"></i>
        </div>
        <div class="search-item-info">
          <span class="search-item-title">${escapeHtml(item.name)}</span>
          <span class="search-item-desc">${escapeHtml(detail)}</span>
        </div>
        ${catLabel ? `<span class="search-item-badge">${escapeHtml(catLabel)}</span>` : ''}
      `;

      attachSearchRowSelectHandler(row, () => selectSearchResult(item));
      container.appendChild(row);
    });
  } else {
    // Zero results notice
    const emptyRow = document.createElement('div');
    emptyRow.style.padding = '0.75rem 1rem';
    emptyRow.style.fontSize = '0.8rem';
    emptyRow.style.color = 'var(--stone-500)';
    emptyRow.style.textAlign = 'center';
    emptyRow.textContent = 'No matching places found on map';
    container.appendChild(emptyRow);
  }

  // ALWAYS append: "Add as custom place" action card!
  const customRow = document.createElement('div');
  customRow.className = 'search-result-item search-result-custom';
  customRow.tabIndex = 0;
  customRow.innerHTML = `
    <div class="search-item-icon-box custom-icon-box">
      <i data-lucide="plus" style="width: 16px; height: 16px;"></i>
    </div>
    <div class="search-item-info">
      <span class="search-item-title">Add "<strong>${escapeHtml(query)}</strong>" as custom place</span>
      <span class="search-item-desc">Not on map? Add custom place with manual details</span>
    </div>
    <span class="search-item-badge custom-badge">Custom</span>
  `;
  attachSearchRowSelectHandler(customRow, () => selectCustomPlaceFallback(query));
  container.appendChild(customRow);

  container.classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
}

function selectSearchResult(item) {
  const nameInput = document.getElementById('formName');
  const cityInput = document.getElementById('formCity');
  const countryInput = document.getElementById('formCountry');
  const addressInput = document.getElementById('formAddress');
  const latInput = document.getElementById('formLat');
  const lngInput = document.getElementById('formLng');
  const catInput = document.getElementById('formCategory');
  const searchInput = document.getElementById('modalPlaceSearchInput');
  const searchResults = document.getElementById('modalSearchResults');
  const chipContainer = document.getElementById('selectedPlaceChipContainer');
  const chipText = document.getElementById('selectedPlaceChipText');

  if (nameInput) { nameInput.value = item.name; nameInput.dataset.autofilled = 'true'; }
  if (cityInput && item.city) { cityInput.value = item.city; cityInput.dataset.autofilled = 'true'; }
  if (countryInput && item.country) { countryInput.value = item.country; countryInput.dataset.autofilled = 'true'; }
  if (addressInput && item.address) { addressInput.value = item.address; addressInput.dataset.autofilled = 'true'; }
  if (latInput && item.lat) latInput.value = item.lat;
  if (lngInput && item.lng) lngInput.value = item.lng;
  if (catInput && item.category) catInput.value = normalizeCategory(item.category);

  // Auto-generate Google Maps link for the selected place
  const mapUrlInput = document.getElementById('formMapUrl');
  const clearMapBtn = document.getElementById('clearMapUrlBtn');
  const indicator = document.getElementById('mapAutofillIndicator');
  const generatedMapUrl = (item.lat && item.lng)
    ? `https://www.google.com/maps/search/?api=1&query=${item.lat},${item.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.name + (item.city ? ', ' + item.city : ''))}`;
  if (mapUrlInput) {
    mapUrlInput.value = generatedMapUrl;
    if (clearMapBtn) clearMapBtn.classList.remove('hidden');
    if (indicator) indicator.classList.remove('hidden');
  }

  if (chipContainer && chipText) {
    chipText.textContent = `📍 ${item.name}${item.city ? ` (${item.city})` : ''}`;
    chipContainer.classList.remove('hidden');
  }

  if (searchResults) searchResults.classList.add('hidden');
  if (searchInput) searchInput.value = '';
  const clearBtn = document.getElementById('clearModalSearchBtn');
  if (clearBtn) clearBtn.classList.add('hidden');

  showToast(`📍 Found on map: ${item.name}`);
  if (window.lucide) lucide.createIcons();
}

function selectCustomPlaceFallback(query) {
  const nameInput = document.getElementById('formName');
  const cityInput = document.getElementById('formCity');
  const searchInput = document.getElementById('modalPlaceSearchInput');
  const searchResults = document.getElementById('modalSearchResults');
  const chipContainer = document.getElementById('selectedPlaceChipContainer');
  const chipText = document.getElementById('selectedPlaceChipText');

  if (nameInput) {
    nameInput.value = query;
    nameInput.dataset.autofilled = 'true';
  }

  // Pre-fill a search link for custom place
  const mapUrlInput = document.getElementById('formMapUrl');
  const clearMapBtn = document.getElementById('clearMapUrlBtn');
  if (mapUrlInput && !mapUrlInput.value) {
    mapUrlInput.value = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    if (clearMapBtn) clearMapBtn.classList.remove('hidden');
  }

  if (chipContainer && chipText) {
    chipText.textContent = `✨ Custom Place: ${query}`;
    chipContainer.classList.remove('hidden');
  }

  if (searchResults) searchResults.classList.add('hidden');
  if (searchInput) searchInput.value = '';
  const clearBtn = document.getElementById('clearModalSearchBtn');
  if (clearBtn) clearBtn.classList.add('hidden');

  if (cityInput && !cityInput.value) {
    cityInput.focus();
  }

  showToast(`✨ Adding "${query}" as custom place. Enter details below!`);
  if (window.lucide) lucide.createIcons();
}

async function handleMapUrlAutofill() {
  const mapUrlInput = document.getElementById('formMapUrl');
  const indicator = document.getElementById('mapAutofillIndicator');
  if (!mapUrlInput) return;

  const url = mapUrlInput.value.trim();
  if (!url) {
    if (indicator) indicator.classList.add('hidden');
    return;
  }

  const extracted = parseGoogleMapsUrl(url);
  let filledAny = false;

  if (extracted) {
    if (extracted.name) {
      const nameInput = document.getElementById('formName');
      if (nameInput && (!nameInput.value || nameInput.dataset.autofilled === 'true')) {
        nameInput.value = extracted.name;
        nameInput.dataset.autofilled = 'true';
        filledAny = true;
      }
    }

    if (extracted.city) {
      const cityInput = document.getElementById('formCity');
      if (cityInput && (!cityInput.value || cityInput.dataset.autofilled === 'true')) {
        cityInput.value = extracted.city;
        cityInput.dataset.autofilled = 'true';
        filledAny = true;
      }
    }

    if (extracted.neighbourhood) {
      const addrInput = document.getElementById('formAddress');
      if (addrInput && (!addrInput.value || addrInput.dataset.autofilled === 'true')) {
        addrInput.value = extracted.neighbourhood;
        addrInput.dataset.autofilled = 'true';
        filledAny = true;
      }
    }

    if (extracted.country) {
      const countryInput = document.getElementById('formCountry');
      if (countryInput && (!countryInput.value || countryInput.dataset.autofilled === 'true')) {
        countryInput.value = extracted.country;
        countryInput.dataset.autofilled = 'true';
        filledAny = true;
      }
    }

    if (extracted.lat && extracted.lng) {
      document.getElementById('formLat').value = extracted.lat;
      document.getElementById('formLng').value = extracted.lng;
      filledAny = true;
    }

    if (indicator) indicator.classList.remove('hidden');
    if (filledAny && (extracted.name || extracted.city)) {
      const detectedInfo = extracted.name 
        ? `✨ Auto-detected: "${extracted.name}"${extracted.city ? ` in ${extracted.city}` : ''}`
        : `✨ Auto-detected city: "${extracted.city}"`;
      showToast(detectedInfo);
    }
  } else {
    if (indicator) indicator.classList.add('hidden');
  }

  // 2. Fetch server-side resolution for shortened links & metadata (Supabase Edge Function, with local serve.py fallback)
  const hiddenPhotoInput = document.getElementById('formPhotoUrl');
  const userHasUploadedPhoto = hiddenPhotoInput && hiddenPhotoInput.value && hiddenPhotoInput.dataset.source === 'manual';

  try {
    let data = null;

    if (supabaseClient) {
      const { data: fnData, error: fnErr } = await supabaseClient.functions.invoke('resolve-maps', {
        body: { url }
      });
      if (!fnErr && fnData && !fnData.error) {
        data = fnData;
      }
    }

    if (!data && isLocalSyncServer()) {
      const res = await fetch(`/api/resolve-maps?url=${encodeURIComponent(url)}`);
      if (res.ok) {
        data = await res.json();
      }
    }

    if (data) {
      const currentSource = hiddenPhotoInput ? hiddenPhotoInput.dataset.source : '';
      if (data.photoUrl && !userHasUploadedPhoto && currentSource !== 'manual') {
        setPhotoPreview(data.photoUrl, 'map');
        showToast(`📸 Photo auto-fetched from Google Maps`);
      }
      if (data.name) {
        const nameInput = document.getElementById('formName');
        if (nameInput && (!nameInput.value || nameInput.dataset.autofilled === 'true')) {
          nameInput.value = data.name;
          nameInput.dataset.autofilled = 'true';
        }
      }
      if (data.city) {
        const cityInput = document.getElementById('formCity');
        if (cityInput && (!cityInput.value || cityInput.dataset.autofilled === 'true')) {
          cityInput.value = data.city;
          cityInput.dataset.autofilled = 'true';
        }
      }
      if (data.country) {
        const countryInput = document.getElementById('formCountry');
        if (countryInput && (!countryInput.value || countryInput.dataset.autofilled === 'true')) {
          countryInput.value = data.country;
          countryInput.dataset.autofilled = 'true';
        }
      }
      if (data.lat && data.lng) {
        document.getElementById('formLat').value = data.lat;
        document.getElementById('formLng').value = data.lng;
      }
      if (indicator && (data.name || data.city || (data.lat && data.lng))) {
        indicator.classList.remove('hidden');
        showToast(data.name ? `✨ Detected: ${data.name}${data.city ? ' (' + data.city + ')' : ''}` : `✨ Location detected from link`);
      }
    }
  } catch (e) {
    // Ignore server error and proceed to geocode fallback
  }

  // 3. Fallback: If City is still empty but coordinates exist, reverse geocode in browser!
  const curCityInput = document.getElementById('formCity');
  if (curCityInput && (!curCityInput.value || curCityInput.dataset.autofilled === 'true')) {
    const latVal = parseFloat(document.getElementById('formLat').value);
    const lngVal = parseFloat(document.getElementById('formLng').value);
    if (!isNaN(latVal) && !isNaN(lngVal) && latVal !== 0) {
      try {
        const geoRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latVal}&lon=${lngVal}&zoom=12`, {
          headers: { 'Accept': 'application/json' }
        });
        if (geoRes.ok) {
          const geoData = await geoRes.json();
          if (geoData && geoData.address) {
            const detectedCity = geoData.address.town || 
                                 geoData.address.city || 
                                 geoData.address.village || 
                                 geoData.address.municipality || 
                                 geoData.address.suburb || 
                                 geoData.address.county;
            if (detectedCity && (!curCityInput.value || curCityInput.dataset.autofilled === 'true')) {
              curCityInput.value = detectedCity;
              curCityInput.dataset.autofilled = 'true';
              showToast(`📍 Auto-detected city: "${detectedCity}"`);
            }
            const countryInput = document.getElementById('formCountry');
            if (countryInput && geoData.address.country && (!countryInput.value || countryInput.dataset.autofilled === 'true')) {
              countryInput.value = geoData.address.country;
              countryInput.dataset.autofilled = 'true';
            }
          }
        }
      } catch (err) {
        // Silently continue if reverse geocode fails
      }
    }
  }
}

// ========================================================
// CRUD & FORM OPERATIONS
// ========================================================
function setStarRating(num, isHover = false) {
  const stars = document.querySelectorAll('.star-btn');
  const labelEl = document.getElementById('starRatingLabel');
  const starsInput = document.getElementById('formRatingStars');
  const ratingInput = document.getElementById('formRating');

  // If num is null/0/empty, reset stars to unselected
  if (!num) {
    stars.forEach(btn => {
      btn.classList.remove('active', 'hovered', 'wave-filling', 'wave-unfilling');
    });
    if (labelEl) {
      labelEl.textContent = 'Select rating (1 to 5 stars)';
      labelEl.style.color = 'var(--stone-500)';
      labelEl.style.fontWeight = '500';
    }
    if (!isHover) {
      if (starsInput) starsInput.value = '';
      if (ratingInput) ratingInput.value = '';
    }
    return;
  }

  const clamped = Math.max(1, Math.min(5, num));
  const prevRating = parseInt(starsInput?.value || '0', 10);

  if (isHover) {
    stars.forEach(btn => {
      const s = parseInt(btn.dataset.star, 10);
      btn.classList.toggle('hovered', s <= clamped);
    });
  } else {
    // 2. Star rating with a wave:
    // If filling up (clamped > prevRating): wave rolling left to right with ~40ms delay
    if (clamped > prevRating) {
      stars.forEach(btn => {
        const s = parseInt(btn.dataset.star, 10);
        btn.classList.remove('hovered');
        if (s <= clamped) {
          if (s > prevRating) {
            const delay = (s - prevRating - 1) * 40;
            setTimeout(() => {
              btn.classList.add('active', 'wave-filling');
              setTimeout(() => btn.classList.remove('wave-filling'), 300);
            }, delay);
          } else {
            btn.classList.add('active');
          }
        } else {
          btn.classList.remove('active', 'wave-filling', 'wave-unfilling');
        }
      });
    } 
    // If lowering rating (clamped < prevRating): unfill wave from right to left with ~40ms delay
    else if (clamped < prevRating) {
      stars.forEach(btn => {
        const s = parseInt(btn.dataset.star, 10);
        btn.classList.remove('hovered');
        if (s <= clamped) {
          btn.classList.add('active');
          btn.classList.remove('wave-filling', 'wave-unfilling');
        } else {
          if (s <= prevRating) {
            const delay = (prevRating - s) * 40;
            setTimeout(() => {
              btn.classList.remove('active');
              btn.classList.add('wave-unfilling');
              setTimeout(() => btn.classList.remove('wave-unfilling'), 250);
            }, delay);
          } else {
            btn.classList.remove('active', 'wave-filling', 'wave-unfilling');
          }
        }
      });
    } else {
      // Same rating clicked: ensure active states
      stars.forEach(btn => {
        const s = parseInt(btn.dataset.star, 10);
        btn.classList.remove('hovered');
        btn.classList.toggle('active', s <= clamped);
      });
    }

    if (starsInput) starsInput.value = clamped;
    if (ratingInput) ratingInput.value = STAR_RATING_KEYS[clamped] || 'must_visit';
  }

  const targetNum = isHover ? clamped : (parseInt(starsInput?.value || '0', 10) || clamped);
  if (labelEl) {
    if (targetNum > 0) {
      labelEl.textContent = STAR_DESCRIPTIONS[targetNum] || `${targetNum} Stars`;
      labelEl.style.color = 'var(--stone-800)';
      labelEl.style.fontWeight = '700';
    } else {
      labelEl.textContent = 'Select rating (1 to 5 stars)';
      labelEl.style.color = 'var(--stone-500)';
      labelEl.style.fontWeight = '500';
    }
  }
}

function setVisitStatus(isVisited) {
  const hiddenInput = document.getElementById('formIsVisited');
  if (hiddenInput) hiddenInput.value = isVisited ? 'true' : 'false';

  const checkbox = document.getElementById('formVisitedCheckbox');
  if (checkbox && checkbox.checked !== isVisited) {
    checkbox.checked = isVisited;
  }

  const toggleCard = document.getElementById('visitToggleCard');
  const toggleTitle = document.getElementById('visitToggleTitle');
  const toggleBadge = document.getElementById('visitToggleBadge');

  if (toggleCard) toggleCard.classList.toggle('saw-on-way', !isVisited);

  const ratingGroup = document.getElementById('formRatingGroup');
  const visitDateGroup = document.getElementById('formVisitDateGroup');
  const notesLabel = document.getElementById('formNotesLabel');
  const notesInput = document.getElementById('formNotes');

  if (isVisited) {
    if (toggleTitle) toggleTitle.textContent = 'I visited / stayed here';
    if (toggleBadge) {
      toggleBadge.textContent = 'Visited';
      toggleBadge.className = 'visit-toggle-badge badge-visited';
    }
    if (ratingGroup) ratingGroup.classList.remove('hidden');
    if (visitDateGroup) visitDateGroup.classList.remove('hidden');
    if (notesLabel) notesLabel.innerHTML = 'Note & personal memory';
    if (notesInput) notesInput.placeholder = 'Why you loved it, ambience, staff, vibe, booking advice...';
  } else {
    if (toggleTitle) toggleTitle.textContent = 'Saw on the way (not stayed yet)';
    if (toggleBadge) {
      toggleBadge.textContent = 'Saw on the way';
      toggleBadge.className = 'visit-toggle-badge badge-saw-on-way';
    }
    if (ratingGroup) ratingGroup.classList.add('hidden');
    if (visitDateGroup) visitDateGroup.classList.add('hidden');
    if (notesLabel) notesLabel.innerHTML = 'Notes & details (contacts, what you saw)';
    if (notesInput) notesInput.placeholder = 'Contact numbers, landmarks, observations...';
  }
  lucide.createIcons();
}

function compressAndResizeImage(file, maxDimension = 1200, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      return reject(new Error('Selected file is not an image'));
    }
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function setPhotoPreview(url, source = 'manual') {
  const prompt = document.getElementById('photoUploadPrompt');
  const previewContainer = document.getElementById('photoPreviewContainer');
  const previewImg = document.getElementById('photoPreviewImg');
  const hiddenInput = document.getElementById('formPhotoUrl');
  const badge = document.getElementById('photoSourceBadge');
  const noticeContainer = document.getElementById('photoNoticeContainer');
  const googleNotice = document.getElementById('googlePhotoReplaceNotice');
  const manualNotice = document.getElementById('manualPhotoNotice');
  const mobileChoice = document.getElementById('mobilePhotoChoice');

  if (url) {
    hiddenInput.value = url;
    hiddenInput.dataset.source = source;
    previewImg.src = url;
    prompt?.classList.add('hidden');
    if (mobileChoice) mobileChoice.classList.add('hidden');
    previewContainer?.classList.remove('hidden');

    if (badge) {
      if (source === 'map') {
        badge.classList.remove('hidden');
        badge.textContent = 'From Google Maps';
      } else {
        badge.classList.add('hidden');
      }
    }

    if (noticeContainer) noticeContainer.classList.remove('hidden');
    if (googleNotice) googleNotice.classList.toggle('hidden', source !== 'map');
    if (manualNotice) manualNotice.classList.toggle('hidden', source === 'map');
  } else {
    hiddenInput.value = '';
    hiddenInput.dataset.source = '';
    previewImg.src = '';
    prompt?.classList.remove('hidden');
    if (mobileChoice) mobileChoice.classList.remove('hidden');
    previewContainer?.classList.add('hidden');
    if (badge) badge.classList.add('hidden');
    if (noticeContainer) noticeContainer.classList.add('hidden');
    if (googleNotice) googleNotice.classList.add('hidden');
    if (manualNotice) manualNotice.classList.add('hidden');
    const fileInput = document.getElementById('formPhotoFile');
    const camInput = document.getElementById('formCameraFile');
    const galInput = document.getElementById('formGalleryFile');
    if (fileInput) fileInput.value = '';
    if (camInput) camInput.value = '';
    if (galInput) galInput.value = '';
  }
  lucide.createIcons();
}

// ========================================================
// MODAL BACKGROUND LOCK & ACCESSIBILITY MANAGEMENT
// ========================================================
function onModalOpen() {
  document.body.classList.add('modal-open');
  const bgElements = [document.querySelector('header'), document.querySelector('main'), document.querySelector('footer')];
  bgElements.forEach(el => {
    if (el) {
      el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', 'true');
    }
  });
}

function onModalClose() {
  const anyOpen = document.querySelectorAll('.modal-backdrop:not(.hidden)').length > 0;
  if (!anyOpen) {
    document.body.classList.remove('modal-open');
    const bgElements = [document.querySelector('header'), document.querySelector('main'), document.querySelector('footer')];
    bgElements.forEach(el => {
      if (el) {
        el.removeAttribute('inert');
        el.removeAttribute('aria-hidden');
      }
    });
  }
}

function openPlaceModal(place = null) {
  if (state.isReadOnly) {
    showToast('Editing is disabled in view-only mode.');
    return;
  }
  const modal = document.getElementById('placeModal');
  const form = document.getElementById('placeForm');
  const heading = document.getElementById('modalHeading');
  const todayStr = new Date().toISOString().split('T')[0];

  form.reset();
  const importHint = document.getElementById('placeModalImportHint');
  if (importHint) importHint.classList.toggle('hidden', Boolean(place));
  const indicator = document.getElementById('mapAutofillIndicator');
  if (indicator) indicator.classList.add('hidden');

  // Reset Place Search & Autocomplete
  const modalSearchInput = document.getElementById('modalPlaceSearchInput');
  if (modalSearchInput) modalSearchInput.value = '';
  const searchResults = document.getElementById('modalSearchResults');
  if (searchResults) { searchResults.classList.add('hidden'); searchResults.innerHTML = ''; }
  const clearSearchBtn = document.getElementById('clearModalSearchBtn');
  if (clearSearchBtn) clearSearchBtn.classList.add('hidden');
  const searchSpinner = document.getElementById('modalSearchSpinner');
  if (searchSpinner) searchSpinner.classList.add('hidden');
  const chipContainer = document.getElementById('selectedPlaceChipContainer');
  if (chipContainer) chipContainer.classList.add('hidden');
  const mapsWrapper = document.getElementById('mapsUrlWrapper');
  if (mapsWrapper) mapsWrapper.classList.remove('hidden');
  const clearMapBtn = document.getElementById('clearMapUrlBtn');

  const isVisited = place ? (place.visited !== false) : true;
  setVisitStatus(isVisited);

  if (place) {
    if (chipContainer && place.name) {
      const chipText = document.getElementById('selectedPlaceChipText');
      if (chipText) chipText.textContent = `📍 ${place.name}${place.city ? ` (${place.city})` : ''}`;
      chipContainer.classList.remove('hidden');
    }
    heading.textContent = 'Edit place';
    document.getElementById('placeId').value = place.id;
    const existingMapUrl = place.mapUrl || getPlaceMapUrl(place) || '';
    const mapUrlInp = document.getElementById('formMapUrl');
    if (mapUrlInp) {
      mapUrlInp.value = existingMapUrl;
      mapUrlInp.dataset.autogenerated = 'false';
      mapUrlInp.dataset.manualCleared = 'false';
    }
    if (clearMapBtn) clearMapBtn.classList.toggle('hidden', !existingMapUrl);
    if (indicator) indicator.classList.toggle('hidden', !existingMapUrl);
    document.getElementById('formName').value = place.name || '';
    document.getElementById('formCity').value = place.city || '';
    document.getElementById('formCountry').value = place.country || 'India';
    document.getElementById('formCategory').value = normalizeCategory(place.category);
    document.getElementById('formAddress').value = place.address || '';

    // Star Rating
    let starVal = getPlaceStars(place);
    setStarRating(starVal, false);

    // Visited on: if valid YYYY-MM-DD, set it; else default to today's date
    if (place.visitDate && /^\d{4}-\d{2}-\d{2}$/.test(place.visitDate)) {
      document.getElementById('formVisitDate').value = place.visitDate;
    } else {
      document.getElementById('formVisitDate').value = todayStr;
    }

    document.getElementById('formLat').value = place.lat || '';
    document.getElementById('formLng').value = place.lng || '';
    document.getElementById('formNotes').value = place.notes || '';
    
    // Photo
    setPhotoPreview(place.photoUrl || null, place.photoSource || 'manual');
    if (document.getElementById('formPhotoUrlInput')) {
      document.getElementById('formPhotoUrlInput').value = place.photoUrl || '';
    }
  } else {
    heading.textContent = 'Add new place';
    document.getElementById('placeId').value = '';
    const mapUrlInp = document.getElementById('formMapUrl');
    if (mapUrlInp) {
      mapUrlInp.value = '';
      mapUrlInp.dataset.autogenerated = 'false';
      mapUrlInp.dataset.manualCleared = 'false';
    }
    if (clearMapBtn) clearMapBtn.classList.add('hidden');
    if (indicator) indicator.classList.add('hidden');
    document.getElementById('formName').value = '';
    document.getElementById('formName').dataset.autofilled = 'false';
    document.getElementById('formCity').dataset.autofilled = 'false';
    document.getElementById('formAddress').dataset.autofilled = 'false';
    document.getElementById('formCountry').dataset.autofilled = 'false';
    document.getElementById('formLat').value = '';
    document.getElementById('formLng').value = '';
    
    // Default country: India
    document.getElementById('formCountry').value = 'India';

    if (state.selectedCity !== 'all') {
      document.getElementById('formCity').value = state.selectedCity;
      const existing = state.places.find(p => p.city.toLowerCase() === state.selectedCity.toLowerCase());
      if (existing && existing.country) {
        document.getElementById('formCountry').value = existing.country;
      }
    } else {
      document.getElementById('formCity').value = '';
    }

    if (state.selectedCategory !== 'all') {
      document.getElementById('formCategory').value = state.selectedCategory;
    } else {
      document.getElementById('formCategory').value = 'food';
    }

    // Rating: EMPTY BY DEFAULT!
    setStarRating(null, false);

    // Auto-select today's date
    document.getElementById('formVisitDate').value = todayStr;

    document.getElementById('formNotes').value = '';

    // Reset photo
    setPhotoPreview(null);
    if (document.getElementById('formPhotoUrlInput')) {
      document.getElementById('formPhotoUrlInput').value = '';
    }
  }

  lucide.createIcons();
  modal.classList.remove('hidden');
  const formBody = document.querySelector('#placeModal .modal-form-body');
  if (formBody) formBody.scrollTop = 0;
  onModalOpen();

  // Push history entry so phone/browser Back button closes this page cleanly
  try {
    if (!window.history.state || window.history.state.modal !== 'placeModal') {
      window.history.pushState({ modal: 'placeModal' }, '');
    }
  } catch (e) {}

  // On desktop, set focus to the Google Maps Link input; on mobile, avoid popping up the URL keyboard or stealing focus from search
  if (!window.matchMedia('(max-width: 768px)').matches) {
    setTimeout(() => {
      const mapInput = document.getElementById('formMapUrl');
      if (mapInput) mapInput.focus();
    }, 100);
  }
}

function closePlaceModal(fromPopState = false) {
  const modal = document.getElementById('placeModal');
  if (modal) modal.classList.add('hidden');
  onModalClose();

  if (!fromPopState) {
    try {
      if (window.history.state && window.history.state.modal === 'placeModal') {
        window.history.back();
      }
    } catch (e) {}
  }
}

async function handlePlaceFormSubmit(e) {
  e.preventDefault();

  try {
    const isVisited = document.getElementById('formIsVisited').value === 'true';
    const id = document.getElementById('placeId').value || ('place-' + Date.now());
    let mapUrl = document.getElementById('formMapUrl').value.trim();
    const name = document.getElementById('formName').value.trim();
    const city = document.getElementById('formCity').value.trim();
    const country = document.getElementById('formCountry').value.trim() || 'India';
    const address = document.getElementById('formAddress').value.trim();
    const category = document.getElementById('formCategory').value;
    const stars = isVisited ? parseInt(document.getElementById('formRatingStars').value || '0', 10) : null;
    const visitDate = isVisited ? document.getElementById('formVisitDate').value.trim() : '';
    const notes = document.getElementById('formNotes') ? document.getElementById('formNotes').value.trim() : '';
    const photoInputEl = document.getElementById('formPhotoUrl');
    const photoUrl = photoInputEl ? photoInputEl.value.trim() : '';
    const photoSource = (photoInputEl && photoInputEl.dataset.source) ? photoInputEl.dataset.source : 'manual';
    let lat = parseFloat(document.getElementById('formLat').value);
    let lng = parseFloat(document.getElementById('formLng').value);

    // Validate mandatory fields
    if (!name) {
      showToast('Please enter the place name');
      document.getElementById('formName').focus();
      return;
    }
    if (!city) {
      showToast('Please enter the city');
      document.getElementById('formCity').focus();
      return;
    }
    if (!country) {
      showToast('Please enter the country');
      document.getElementById('formCountry').focus();
      return;
    }

    if (isVisited) {
      if (!stars || isNaN(stars) || stars < 1 || stars > 5) {
        showToast('Please select a rating (1 to 5 stars)');
        const starWidget = document.getElementById('starRatingWidget');
        if (starWidget) {
          starWidget.style.borderColor = '#ef4444';
          starWidget.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => starWidget.style.borderColor = '', 2000);
        }
        return;
      }
      if (!visitDate) {
        showToast('Please select the date visited');
        document.getElementById('formVisitDate').focus();
        return;
      }
    }

    const rating = isVisited ? (STAR_RATING_KEYS[stars] || 'must_visit') : '';

    if (isNaN(lat) || isNaN(lng) || lat === 0) {
      const existingWithCoords = state.places.find(p => p.city && p.city.toLowerCase() === city.toLowerCase() && typeof p.lat === 'number' && p.lat !== 0);
      if (existingWithCoords) {
        lat = existingWithCoords.lat + (Math.random() - 0.5) * 0.015;
        lng = existingWithCoords.lng + (Math.random() - 0.5) * 0.015;
      } else {
        // Automatically geocode the City & Country so custom places drop a pin accurately
        try {
          const geoRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(city + ', ' + country)}&limit=1`, {
            headers: { 'Accept': 'application/json' }
          });
          if (geoRes.ok) {
            const geoData = await geoRes.json();
            if (geoData && geoData.length > 0) {
              lat = parseFloat(geoData[0].lat) + (Math.random() - 0.5) * 0.012;
              lng = parseFloat(geoData[0].lon) + (Math.random() - 0.5) * 0.012;
            }
          }
        } catch (e) {
          // Ignore network failure
        }
        if (isNaN(lat) || isNaN(lng) || lat === 0) {
          lat = 20.5937; // Center of India fallback
          lng = 78.9629;
        }
      }
    }

    if (!mapUrl) {
      mapUrl = getPlaceMapUrl({ name, city, country, lat, lng });
    }

    const existingIndex = state.places.findIndex(p => p.id === id);

    // Normalize city casing against existing saved cities (e.g. "jaipur" -> "Jaipur")
    let normalizedCity = city.trim();
    const matchedCityPlace = state.places.find(p => (p.city || '').trim().toLowerCase() === normalizedCity.toLowerCase());
    if (matchedCityPlace && matchedCityPlace.city) {
      normalizedCity = matchedCityPlace.city.trim();
    } else if (normalizedCity) {
      normalizedCity = normalizedCity.charAt(0).toUpperCase() + normalizedCity.slice(1);
    }

    // Warn & block accidental duplicate place (case-insensitive name + city check)
    const normalizedName = name.trim();
    const duplicatePlace = state.places.find(p =>
      p.id !== id &&
      (p.name || '').trim().toLowerCase() === normalizedName.toLowerCase() &&
      (p.city || '').trim().toLowerCase() === normalizedCity.toLowerCase()
    );
    if (duplicatePlace) {
      showToast(`"${duplicatePlace.name}" in ${normalizedCity} already exists`);
      const nameEl = document.getElementById('formName');
      if (nameEl) nameEl.focus();
      return;
    }

    const placeData = {
      id,
      name: normalizedName,
      city: normalizedCity,
      country,
      category,
      visited: isVisited,
      rating,
      stars,
      visitDate,
      address,
      lat,
      lng,
      mapUrl,
      photoUrl,
      photoSource,
      notes,
      createdAt: existingIndex >= 0 ? state.places[existingIndex].createdAt : Date.now(),
      updatedAt: Date.now()
    };

    if (existingIndex >= 0) {
      state.places[existingIndex] = placeData;
      showToast(`Updated "${name}"`);
    } else {
      state.places.unshift(placeData);
      state.justAddedPlaceId = placeData.id;
      if (window.innerWidth <= 768) {
        if (window.updateLayoutMode) window.updateLayoutMode('map');
      } else if (state.viewMode === 'grid') {
        if (window.updateLayoutMode) window.updateLayoutMode('split');
      }
      showToast('Saved new place');
    }

    savePlacesToStorage(true);
    upsertPlaceToSupabase(placeData);
    closePlaceModal();
    renderApp();
    handlePendingSuggestionAfterSave();
  } catch (err) {
    console.error('Error saving place in handlePlaceFormSubmit:', err);
    showToast('Failed to save: ' + (err.message || 'unknown error'));
  }
}

// Preview / trigger pin drop animation anytime
window.triggerPinDrop = function(placeId) {
  const targetId = placeId || (state.places[0] && state.places[0].id);
  if (!targetId) return;
  const place = state.places.find(p => p.id === targetId);
  if (!place) return;
  state.justAddedPlaceId = targetId;
  if (window.innerWidth <= 768) {
    if (window.updateLayoutMode) window.updateLayoutMode('map');
  } else if (state.viewMode === 'grid') {
    if (window.updateLayoutMode) window.updateLayoutMode('split');
  }
  renderApp();
};

window.editPlace = function(id) {
  const place = state.places.find(p => p.id === id);
  if (place) {
    openPlaceModal(place);
  }
};

window.editPlaceWithVisited = function(id, isVisited) {
  const place = state.places.find(p => p.id === id);
  if (place) {
    openPlaceModal(place);
    setVisitStatus(isVisited);
    if (isVisited) {
      setTimeout(() => {
        const starBtn = document.querySelector('.star-btn[data-star="5"]');
        if (starBtn) starBtn.focus();
      }, 150);
    }
  }
};

window.quickToggleSawOnWay = function(id) {
  const place = state.places.find(p => p.id === id);
  if (!place) return;
  if (state.isReadOnly) {
    showToast('View-only mode — sign in as owner to edit.');
    return;
  }
  place.visited = false;
  place.updatedAt = Date.now();
  savePlacesToStorage(true);
  upsertPlaceToSupabase(place);
  renderApp();
  showToast(`Marked "${place.name}" as saw on the way`);
};

window.mobilePhotoSheetTarget = null;

window.openMobilePhotoSheet = function(target) {
  window.mobilePhotoSheetTarget = target;
  const sheet = document.getElementById('mobilePhotoActionSheet');
  const titleEl = document.getElementById('mobileSheetTitle');
  if (sheet) {
    if (titleEl) {
      if (target === 'modal') {
        titleEl.textContent = 'Add Place Photo';
      } else {
        const place = state.places.find(p => p.id === target);
        titleEl.textContent = place ? `Photo: ${place.name}` : 'Change Photo';
      }
    }
    sheet.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
    requestAnimationFrame(() => {
      sheet.classList.add('active');
    });
  }
};

window.closeMobilePhotoSheet = function() {
  const sheet = document.getElementById('mobilePhotoActionSheet');
  if (sheet) {
    sheet.classList.remove('active');
    setTimeout(() => {
      sheet.classList.add('hidden');
      window.mobilePhotoSheetTarget = null;
    }, 250);
  } else {
    window.mobilePhotoSheetTarget = null;
  }
};

window.quickChangePhoto = function(placeId) {
  const place = state.places.find(p => p.id === placeId);
  if (!place) return;
  if (window.innerWidth <= 768) {
    window.openMobilePhotoSheet(placeId);
  } else {
    state.targetPhotoPlaceId = placeId;
    const input = document.getElementById('quickPhotoInput');
    if (input) {
      input.value = '';
      input.click();
    }
  }
};

window.deletePlace = function(id) {
  if (state.isReadOnly) {
    showToast('View-only mode — sign in as owner to delete.');
    return;
  }
  const place = state.places.find(p => p.id === id);
  if (!place) return;

  if (confirm(`Are you sure you want to remove "${place.name}" from your collection?`)) {
    state.places = state.places.filter(p => p.id !== id);
    savePlacesToStorage(true);
    deletePlaceFromSupabase(id);
    if (typeof window.closePlaceDetailPage === 'function') {
      const dp = document.getElementById('placeDetailPage');
      if (dp && !dp.classList.contains('hidden')) window.closePlaceDetailPage();
    }
    renderApp();
    showToast(`Removed "${place.name}"`);
  }
};

// ========================================================
// MOBILE FULL-PAGE PLACE DETAILS VIEW
// ========================================================
let activeDetailPlaceId = null;

window.openPlaceDetailPage = function(id) {
  const place = state.places.find(p => p.id === id);
  const page = document.getElementById('placeDetailPage');
  const body = document.getElementById('placeDetailBody');
  if (!place || !page || !body) return;

  activeDetailPlaceId = place.id;
  const catKey = normalizeCategory(place.category);
  const catMeta = CATEGORIES[catKey] || { label: catKey, icon: 'map-pin', color: '#0e5c63', bgLight: '#e8f8f5', textDark: '#0e5c63' };
  const isVisited = place.visited !== false;
  const stars = isVisited ? getPlaceStars(place) : null;
  const locParts = [];
  if (place.address) locParts.push(place.address.trim());
  if (place.city && !locParts.some(p => p.toLowerCase().includes(place.city.trim().toLowerCase()))) {
    locParts.push(place.city.trim());
  }
  if (place.country && !locParts.some(p => p.toLowerCase().includes(place.country.trim().toLowerCase()))) {
    locParts.push(place.country.trim());
  }
  const fullLocation = locParts.join(', ');
  const mapUrl = getPlaceMapUrl(place);

  const heroHtml = place.photoUrl
    ? `<div class="place-detail-hero"><img src="${escapeHtml(place.photoUrl)}" alt="${escapeHtml(place.name)}" loading="lazy"></div>`
    : `<div class="place-detail-hero" style="background-color: ${catMeta.bgLight}; color: ${catMeta.color};"><i data-lucide="${catMeta.icon}" style="width: 56px; height: 56px; stroke-width: 1.6;"></i></div>`;

  const ratingHtml = (isVisited && stars)
    ? `<div class="place-detail-rating"><span>★</span><span>${stars}</span></div>`
    : '';

  const statusHtml = isVisited
    ? `<span class="mobile-visited-pill"><i data-lucide="check" style="width: 13px; height: 13px;"></i>Visited${place.visitDate ? ' · ' + escapeHtml(formatVisitDate(place.visitDate)) : ''}</span>`
    : `<span class="mobile-saw-pill"><i data-lucide="eye" style="width: 13px; height: 13px;"></i>Saw on the way</span>`;

  const notesHtml = place.notes
    ? `<div class="place-detail-notes-card">
         <div class="place-detail-notes-label">Notes & memories</div>
         <div class="place-detail-notes-text">${escapeHtml(place.notes)}</div>
       </div>`
    : '';

  body.innerHTML = `
    ${heroHtml}
    <div class="place-detail-title-row">
      <h2 class="place-detail-name">${escapeHtml(place.name)}</h2>
      ${ratingHtml}
    </div>
    <div class="place-detail-badges">
      <span class="mobile-cat-pill" style="background-color: ${catMeta.bgLight}; color: ${catMeta.textDark};">
        <i data-lucide="${catMeta.icon}" style="width: 13px; height: 13px;"></i>
        ${escapeHtml(catMeta.label)}
      </span>
      ${statusHtml}
    </div>
    ${fullLocation ? `
      <div class="place-detail-location-card">
        <i data-lucide="map-pin" style="width: 17px; height: 17px; color: var(--brand-600); flex-shrink: 0; margin-top: 2px;"></i>
        <span>${escapeHtml(fullLocation)}</span>
      </div>` : ''}
    ${notesHtml}
  `;

  // Single-place Share button in mobile Place Details top bar (visible for both owner & view-only)
  const detailShareBtn = document.getElementById('placeDetailShareBtn');
  if (detailShareBtn) {
    detailShareBtn.onclick = () => window.shareSinglePlace(place.id);
  }

  // Owner-only Edit / Delete buttons in top bar
  const ownerActions = document.getElementById('placeDetailOwnerActions');
  const editBtn = document.getElementById('placeDetailEditBtn');
  const deleteBtn = document.getElementById('placeDetailDeleteBtn');
  if (ownerActions) {
    if (state.isReadOnly) {
      ownerActions.classList.add('hidden');
    } else {
      ownerActions.classList.remove('hidden');
      if (editBtn) editBtn.onclick = () => {
        window.closePlaceDetailPage(true);
        window.editPlace(place.id);
      };
      if (deleteBtn) deleteBtn.onclick = () => window.deletePlace(place.id);
    }
  }

  // Footer Google Maps link & Show on Map button
  const gmapsLink = document.getElementById('placeDetailGoogleMapsLink');
  if (gmapsLink) {
    gmapsLink.href = mapUrl || '#';
    gmapsLink.style.display = mapUrl ? 'inline-flex' : 'none';
  }

  const showMapBtn = document.getElementById('placeDetailShowOnMapBtn');
  if (showMapBtn) {
    const hasCoords = !isNaN(parseFloat(place.lat)) && !isNaN(parseFloat(place.lng)) && parseFloat(place.lat) !== 0;
    showMapBtn.style.display = hasCoords ? 'inline-flex' : 'none';
    showMapBtn.onclick = () => {
      window.closePlaceDetailPage(true);
      if (window.updateLayoutMode) window.updateLayoutMode('map');
      setTimeout(() => {
        if (map) {
          map.invalidateSize();
          map.setView([parseFloat(place.lat), parseFloat(place.lng)], 16, { animate: true });
        }
      }, 150);
    };
  }

  page.classList.remove('hidden');
  body.scrollTop = 0;
  document.body.classList.add('modal-open');
  if (window.lucide) lucide.createIcons();

  try {
    if (!window.history.state || window.history.state.modal !== 'placeDetailPage') {
      window.history.pushState({ modal: 'placeDetailPage' }, '');
    }
  } catch (e) {}
};

window.closePlaceDetailPage = function(fromPopState = false) {
  const page = document.getElementById('placeDetailPage');
  if (page) page.classList.add('hidden');
  activeDetailPlaceId = null;

  const anyModalOpen = document.querySelectorAll('.modal-backdrop:not(.hidden)').length > 0;
  if (!anyModalOpen) {
    document.body.classList.remove('modal-open');
  }

  if (!fromPopState) {
    try {
      if (window.history.state && window.history.state.modal === 'placeDetailPage') {
        window.history.back();
      }
    } catch (e) {}
  }
};

window.toggleCardMenu = function(placeId, event) {
  if (event) {
    event.stopPropagation();
  }
  const menu = document.getElementById(`cardMenu-${placeId}`);
  if (!menu) return;

  const isHidden = menu.classList.contains('hidden');
  window.closeAllCardMenus();
  if (isHidden) {
    menu.classList.remove('hidden');
    lucide.createIcons();
  }
};

window.closeAllCardMenus = function() {
  document.querySelectorAll('.card-menu-dropdown').forEach(m => m.classList.add('hidden'));
};

// ========================================================
// SHARING ENGINE (WhatsApp / Message generator)
// ========================================================
function openShareModal() {
  const modal = document.getElementById('shareModal');
  const scopeSelect = document.getElementById('shareScopeSelect');

  const cityCounts = getCityCounts();
  const sortedCities = Object.keys(cityCounts).sort();

  scopeSelect.innerHTML = '';

  if (state.selectedCity !== 'all') {
    const currentCityOpt = document.createElement('option');
    currentCityOpt.value = `city:${state.selectedCity}`;
    currentCityOpt.textContent = `📍 Only ${state.selectedCity} (${cityCounts[state.selectedCity] || 0} places)`;
    scopeSelect.appendChild(currentCityOpt);
  }

  const allOpt = document.createElement('option');
  allOpt.value = 'all';
  allOpt.textContent = `🌍 All Cities (${state.places.length} places)`;
  scopeSelect.appendChild(allOpt);

  sortedCities.forEach(city => {
    if (city !== state.selectedCity) {
      const opt = document.createElement('option');
      opt.value = `city:${city}`;
      opt.textContent = `📍 ${city} (${cityCounts[city]} places)`;
      scopeSelect.appendChild(opt);
    }
  });

  const webInput = document.getElementById('shareWebUrlInput');
  if (webInput) {
    const url = new URL(window.location.origin + window.location.pathname);
    url.searchParams.delete('view');
    if (viewedProfile && viewedProfile.username) {
      url.searchParams.set('u', viewedProfile.username);
    } else {
      url.searchParams.set('u', DEFAULT_PROFILE_USERNAME);
    }
    webInput.value = url.toString();
  }

  updateSharePreview();
  modal.classList.remove('hidden');
  onModalOpen();
}

function closeShareModal() {
  document.getElementById('shareModal').classList.add('hidden');
  onModalClose();
}

function generateShareText() {
  const scope = document.getElementById('shareScopeSelect').value;
  let targetPlaces = [];
  let headerTitle = '';

  if (scope.startsWith('city:')) {
    const cityName = scope.replace('city:', '');
    targetPlaces = state.places.filter(p => p.city.toLowerCase() === cityName.toLowerCase());
    headerTitle = `✈️ My Travel Guide & Top Recommendations: ${cityName.toUpperCase()}`;
  } else {
    targetPlaces = [...state.places];
    headerTitle = `✈️ My Curated Travel Guide (TravelPins)`;
  }

  if (targetPlaces.length === 0) {
    return 'No places found in this guide.';
  }

  const byCategory = {};
  targetPlaces.forEach(p => {
    const norm = normalizeCategory(p.category);
    if (!byCategory[norm]) byCategory[norm] = [];
    byCategory[norm].push(p);
  });

  let text = `${headerTitle}\n`;
  text += `Here are my favorite spots, things to order, and places to stay!\n`;
  text += `═════════════════════════════════\n\n`;

  const categoryOrder = ['food', 'homestay', 'hotel', 'culture', 'gem', 'transport'];

  categoryOrder.forEach(catKey => {
    const placesInCat = byCategory[catKey];
    if (!placesInCat || placesInCat.length === 0) return;

    const catMeta = CATEGORIES[catKey] || { label: catKey, emoji: '📍' };
    text += `${catMeta.emoji} ${catMeta.label.toUpperCase()}\n`;
    text += `─────────────────────────────────\n`;

    placesInCat.forEach((p, idx) => {
      const isVisited = p.visited !== false;
      const ratingMeta = RATINGS[p.rating] || RATINGS.must_visit;
      const statusLabel = isVisited ? `[${ratingMeta.label}]` : `[Saw on the way]`;
      text += `${idx + 1}. ${p.name} — ${statusLabel}\n`;
      if (p.address || p.city) {
        text += `   📍 ${p.address || p.city}\n`;
      }
      if (p.notes) {
        text += `   📝 Note: ${p.notes}\n`;
      }
      const placeMapLink = getPlaceMapUrl(p);
      if (placeMapLink) {
        text += `   🔗 Maps: ${placeMapLink}\n`;
      }
      text += `\n`;
    });
  });

  text += `Created with TravelPins — Safe travels! 🎒✨`;
  return text;
}

function updateSharePreview() {
  const preview = document.getElementById('shareTextPreview');
  preview.value = generateShareText();
}

function handleCopyShareText() {
  const text = document.getElementById('shareTextPreview').value;
  navigator.clipboard.writeText(text).then(() => {
    const label = document.getElementById('copyBtnLabel');
    label.textContent = 'Copied to clipboard!';
    showToast('Guide copied! Ready to paste into WhatsApp, iMessage, or email.');
    setTimeout(() => {
      label.textContent = 'Copy message';
    }, 2500);
  }).catch(() => {
    showToast('Failed to copy. Please select and copy manually.');
  });
}

function handleCopyWebLink() {
  const input = document.getElementById('shareWebUrlInput');
  if (!input) return;
  navigator.clipboard.writeText(input.value).then(() => {
    const label = document.getElementById('copyWebLinkBtnLabel');
    if (label) label.textContent = 'Copied!';
    showToast('Link copied! Friends viewing this link cannot edit or delete spots.');
    setTimeout(() => {
      if (label) label.textContent = 'Copy link';
    }, 2500);
  }).catch(() => {
    showToast('Failed to copy. Please copy manually.');
  });
}

function handleOpenWhatsApp() {
  const text = document.getElementById('shareTextPreview').value;
  const encoded = encodeURIComponent(text);
  window.open(`https://api.whatsapp.com/send?text=${encoded}`, '_blank');
}

window.shareSinglePlace = function(id) {
  const place = state.places.find(p => p.id === id);
  if (!place) return;

  const normCat = normalizeCategory(place.category);
  const catMeta = CATEGORIES[normCat] || { label: place.category, emoji: '📍' };
  const isVisited = place.visited !== false;
  const ratingMeta = RATINGS[place.rating] || RATINGS.must_visit;
  const statusLabel = isVisited ? `[${ratingMeta.label}]` : `[Saw on the way]`;

  let msg = `Hey! Here is a spot in ${place.city}:\n\n`;
  msg += `${catMeta.emoji} *${place.name}* ${statusLabel}\n`;
  if (place.address) msg += `📍 ${place.address}, ${place.city}\n`;
  if (place.notes) msg += `📝 ${place.notes}\n`;
  const singleMapLink = getPlaceMapUrl(place);
  if (singleMapLink) msg += `🔗 Maps: ${singleMapLink}\n`;

  const encoded = encodeURIComponent(msg);
  window.open(`https://api.whatsapp.com/send?text=${encoded}`, '_blank');
};

// ========================================================
// UTILITIES
// ========================================================
let toastTimeout = null;
let toastExitTimeout = null;

function showToast(msg) {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMsg');
  if (!toast || !toastMsg) return;

  // Clear existing timers: only one toast shows at a time
  if (toastTimeout) clearTimeout(toastTimeout);
  if (toastExitTimeout) clearTimeout(toastExitTimeout);

  toastMsg.textContent = msg;
  toast.classList.remove('hidden', 'toast-exiting');
  toast.classList.add('show');

  // Stays for about 2 seconds, then slides down slightly and fades out (~250ms)
  toastTimeout = setTimeout(() => {
    toast.classList.remove('show');
    toast.classList.add('toast-exiting');
    toastExitTimeout = setTimeout(() => {
      toast.classList.add('hidden');
      toast.classList.remove('toast-exiting');
    }, 280);
  }, 2000);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ========================================================
// AUTOMATIC LIVE RELOAD CLIENT
// ========================================================
(function initLiveReload() {
  if (!window.location.protocol.startsWith('http')) return;

  let initialMtime = null;
  setInterval(async () => {
    try {
      const res = await fetch('/api/live-reload?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.mtime === 'number') {
          if (initialMtime === null) {
            initialMtime = data.mtime;
          } else if (data.mtime > initialMtime) {
            console.log('[TravelPins] File modification detected. Auto-reloading page...');
            window.location.reload();
          }
        }
      }
    } catch (e) {
      // Ignore network errors during reload
    }
  }, 1000);
})();
