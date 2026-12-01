/*
 * DESI GTA 6 — static content config (Araf's Tech)
 * ------------------------------------------------
 * Use this file when you host the game WITHOUT the Django backend
 * (for example GitHub Pages, Netlify, or `python -m http.server`).
 *
 *  - Put ad pictures in  assets/ads/      and list them under `ads`.
 *  - Put voice clips in  assets/voices/   and list them under `voices`.
 *    `text` must match the in-game dialogue EXACTLY (copy it from the Voice Studio).
 *  - effect: none | deep | chipmunk | robot | megaphone | phone | echo | hall
 *
 * Without the Django backend nobody can change ads/voices from inside the game:
 * the 📢 / 🎙️ / 🎵 tools appear only for a logged-in Django admin. Edit this file instead.
 * Note: browsers block folder pictures on 3D billboards when index.html is opened
 * by double-click (file://). Run it through any web server and they work.
 */
window.GAME_CONTENT = {
    contact: "",            // e.g. "01XXXXXXXXX" — printed on the Araf's Tech billboards
    adInterval: 8,          // seconds before the billboards switch to the next ad
    builtinAdsOff: [],      // hide built-in ads: "araf-neon", "araf-repair", "araf-contact", "araf-funny", "araf-beforeafter"

    ads: [
        { title: "araf", image: "assets/bb/e3505afa66cd4548.jpg", fit: "contain", billboards: [] },
        { title: "Ondrobit", image: "assets/bb/ff434800872541c3.jpg", fit: "contain", billboards: [] },
        { title: "dfasf", image: "assets/bb/348bc4ae5e2a476c.jpg", fit: "contain", billboards: [] },
    ],

    voices: [
        // { text: "আইন নিজের হাতে তুলে নিবেন না! গাড়ি সাইড করুন!", speaker: "OC কালা মিয়া (পুলিশ)", audio: "assets/voices/police-1.mp3", effect: "megaphone" },
        // { text: "আহো ভাতিজা আহো! চালে চালে, গাড়ি চালাও!", speaker: "ডিপজল মামা", audio: "assets/voices/dipjol-1.mp3", effect: "deep" },
        // { text: "থাম! এক পা নড়লে গুলি করবো! পুলিশের হাত অনেক লম্বা!", effect: "megaphone" },   // no audio = computer voice with effect
    ]
};
