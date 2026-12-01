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
 * Note: browsers block folder pictures on 3D billboards when index.html is opened
 * by double-click (file://). Run it through any web server and they work.
 * Ads and voices uploaded inside the game (📢 / 🎙️ buttons) work everywhere.
 */
window.GAME_CONTENT = {
    contact: "",            // e.g. "01XXXXXXXXX" — printed on the Araf's Tech billboards

    ads: [
        // { title: "আমার দোকান", image: "assets/ads/my-shop.jpg", fit: "contain" },
    ],

    voices: [
        // { text: "আইন নিজের হাতে তুলে নিবেন না! গাড়ি সাইড করুন!", speaker: "OC কালা মিয়া (পুলিশ)", audio: "assets/voices/police-1.mp3", effect: "megaphone" },
        // { text: "আহো ভাতিজা আহো! চালে চালে, গাড়ি চালাও!", speaker: "ডিপজল মামা", audio: "assets/voices/dipjol-1.mp3", effect: "deep" },
    ]
};
