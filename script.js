import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import { 
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { 
  getFirestore, doc, setDoc, getDocs, collection 
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

// ===================== Firebase Config =====================
const firebaseConfig = {
  apiKey: "AIzaSyCuP-jb7XqPX0vSYJR70VX6X3M2wqB-iyg",
  authDomain: "cafe-finder-bfc01.firebaseapp.com",
  projectId: "cafe-finder-bfc01",
  storageBucket: "cafe-finder-bfc01.firebasestorage.app",
  messagingSenderId: "728529660989",
  appId: "1:728529660989:web:c5807807bc347008f68e54",
  measurementId: "G-TD1H66XBSL"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;

// ===================== Auth Functions =====================
async function signUpUser() {
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;
  try {
    await createUserWithEmailAndPassword(auth, email, password);
    alert("Signed up successfully!");
  } catch (err) {
    alert(err.message);
  }
}

async function loginUser() {
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
    alert("Logged in successfully!");
  } catch (err) {
    alert(err.message);
  }
}

async function logoutUser() {
  await signOut(auth);
  alert("Logged out!");
}

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  console.log("Auth state changed:", user?.email || "No user");
});

// ===================== Cafe Image Helper =====================
function getCafePhoto(name = "cafe", seed = Date.now()) {
  const query = encodeURIComponent(`${name} cafe coffee`);
  return `https://source.unsplash.com/400x250/?${query}&sig=${seed}`;
}

// ===================== Fetch Cafes (Live Location) =====================
async function fetchCafes(lat, lng) {
  const radius = 2000; // 2km
  const overpassUrl = `https://overpass-api.de/api/interpreter?data=[out:json];
    node["amenity"="cafe"](around:${radius},${lat},${lng});
    out;`;

  try {
    const res = await fetch(overpassUrl);
    const data = await res.json();

    const cafes = await Promise.all(data.elements.map(async (place) => {
      const name = place.tags?.name || "Unnamed Cafe";

      // Try OSM address fields first
      let address = place.tags?.["addr:street"] ||
                    place.tags?.["addr:suburb"] ||
                    place.tags?.["addr:neighbourhood"] ||
                    place.tags?.["addr:city"];

      // If still no landmark → fallback to reverse geocoding (Nominatim)
      if (!address) {
        try {
          const reverseUrl = `https://nominatim.openstreetmap.org/reverse?lat=${place.lat}&lon=${place.lon}&format=json`;
          const reverseRes = await fetch(reverseUrl);
          const reverseData = await reverseRes.json();
          address = reverseData.address.suburb || 
                    reverseData.address.neighbourhood || 
                    reverseData.address.city_district ||
                    reverseData.address.city ||
                    "Unknown area";
        } catch (e) {
          address = "Unknown area";
        }
      }

      return {
        name: name,
        place_id: place.id,
        photo: getCafePhoto(name, place.id),
        rating: place.tags?.rating || (Math.random() * 2 + 3).toFixed(1),
        address: address,
        lat: place.lat,
        lon: place.lon
      };
    }));

    displayCards(cafes);
  } catch (err) {
    console.error("Error fetching cafes:", err);
  }
}

// ===================== Display Cards =====================
function displayCards(cafes) {
  const container = document.querySelector(".cards");
  container.innerHTML = "";

  cafes.forEach((cafe, i) => {
    const wrapper = document.createElement("div");
    wrapper.className = "swipe-wrapper";
    wrapper.style.zIndex = 200 - i;

    const card = document.createElement("div");
    card.className = "location-card";

    card.innerHTML = `
  <img src="${cafe.photo}" 
       alt="${cafe.name}" 
       onerror="this.onerror=null;this.src='https://picsum.photos/seed/${cafe.place_id}/400/250';"/>
  <h3>${cafe.name}</h3>
  <p>⭐️ Rating: ${cafe.rating}</p>
  <p>
  <small>
    📍 <a href="https://www.google.com/maps?q=${cafe.lat},${cafe.lon}" 
           target="_blank" 
           rel="noopener noreferrer">${cafe.address}</a>
  </small>
</p>

  <p><small>Swipe right to save 💖</small></p>
`;


    wrapper.appendChild(card);
    container.appendChild(wrapper);

    const hammertime = new Hammer(wrapper);
    hammertime.on("swipeleft", () => {
      wrapper.style.transform = "translateX(-150%) rotate(-15deg)";
      wrapper.style.opacity = 0;
      setTimeout(() => wrapper.remove(), 100);
    });
    hammertime.on("swiperight", () => {
      saveCafe(cafe);
      wrapper.style.transform = "translateX(150%) rotate(15deg)";
      wrapper.style.opacity = 0;
      setTimeout(() => wrapper.remove(), 100);
    });
  });
}

// ===================== Save Cafe to Firestore =====================
async function saveCafe(cafe) {
  if (!currentUser) {
    alert("Login first to save cafes!");
    return;
  }
  try {
    await setDoc(
      doc(db, "users", currentUser.uid, "cafes", cafe.place_id.toString()),
      cafe
    );
    alert(`${cafe.name} saved! ✅`);
  } catch (err) {
    console.error("Error saving cafe:", err);
  }
}

// ===================== Show Saved Cafes =====================
async function showSaved() {
  const container = document.querySelector(".cards");
  container.innerHTML = "";

  if (!currentUser) {
    container.innerHTML = "<p>Please login to view saved cafes.</p>";
    return;
  }

  try {
    const querySnap = await getDocs(collection(db, "users", currentUser.uid, "cafes"));

    if (querySnap.empty) {
      container.innerHTML = "<p>No saved cafes yet 😢</p>";
      return;
    }

    querySnap.forEach(docSnap => {
      const cafe = docSnap.data();
      const card = document.createElement("div");
      card.className = "location-card";
      card.innerHTML = `
  <img src="${cafe.photo}" alt="${cafe.name}" />
  <h3>${cafe.name}</h3>
  <p>⭐️ Rating: ${cafe.rating}</p>
  <p>
    <small>
      📍 <a href="https://www.google.com/maps/search/?api=1&query=${cafe.name.replace(/\s+/g, '+')}" 
             target="_blank" 
             rel="noopener noreferrer">${cafe.address}</a>
    </small>
  </p>
`;

      container.appendChild(card);
    });
  } catch (err) {
    console.error("Error loading saved cafes:", err);
    container.innerHTML = "<p>Error loading saved cafes ⚠️</p>";
  }
}

// ===================== Get Current Location =====================
function getLocation() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        console.log("📍 Current location:", lat, lng);
        fetchCafes(lat, lng);
      },
      () => {
        alert("Location access denied. Using Bangalore center.");
        fetchCafes(12.9716, 77.5946);
      }
    );
  } else {
    alert("Geolocation not supported in this browser.");
    fetchCafes(12.9716, 77.5946);
  }
}

// ===================== Expose to Window =====================
window.signUp = signUpUser;
window.login = loginUser;
window.logout = logoutUser;
window.getLocation = getLocation;
window.showSaved = showSaved;
