/* ==========================================================================
   ACM FST-SBZ — Media manifest
   --------------------------------------------------------------------------
   Drop your photos, posters and videos into assets/media/ and list them here.
   Photos / posters: { src: "assets/media/name.jpg", caption: "Caption" }
   Videos (local file): { src: "assets/media/name.mp4", caption: "Caption" }
   Videos (YouTube):    { youtube: "https://www.youtube.com/embed/VIDEO_ID", caption: "Caption" }
   Team portraits:      "aziz-hajji": "assets/media/team/aziz-hajji.jpg"
   ========================================================================== */

window.ACM_MEDIA = {
  events: {
    photos: [],
    posters: [
      { src: "assets/media/events/tech-day-poster.png", caption: "Tech Day — IZ Academy, Sidi Bouzid (2 December 2026)" }
    ],
    videos: [
      { src: "assets/media/events/integration-2026.mp4", caption: "Journée d'intégration — 14 October 2026" },
      { src: "assets/media/events/journee-ouverte-airfst-2026.mp4", caption: "Journée ouverte (collaboration avec le Club Air-FST) — 1 November 2026" },
      { src: "assets/media/events/tech-day-real.mp4", caption: "Tech Day — IZ Academy, Sidi Bouzid (2 December 2026)" }
    ]
  },
  competitions: {
    photos: [],
    posters: [],
    videos: [
      { src: "assets/media/competitions/hacksprint.mp4", caption: "HackSprint FSTSBZ — lancé le 25 avril 2026" }
    ]
  },
  team: {
    "aziz-hajji": "assets/media/team/aziz-hajji.png",
    "ahmed-boussaoud": "assets/media/team/ahmed-boussaoud.png",
    "mariem-ben-romdhan": "assets/media/team/mariem-ben-romdhan.png",
    "rawen-badri": "assets/media/team/rawen-badri.png",
    "aziz-gharbi": "assets/media/team/aziz-gharbi.png",
    "ridha-haouali": "assets/media/team/ridha-haouali.png",
    "hedi-naouali": "assets/media/team/hedi-naouali.png",
    "khalil-chaalane": "assets/media/team/khalil-chaalane.png",
    "mouhamed-bettaleb": "assets/media/team/mouhamed-bettaleb.png"
  }
};
