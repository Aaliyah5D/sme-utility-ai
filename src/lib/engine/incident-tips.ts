import type { IncidentType } from "../types";

/** Practical, generic guidance per incident type (not municipal-specific facts). */
export const INCIDENT_TIPS: Record<IncidentType, string[]> = {
  electricity_outage: [
    "Check whether neighbours are also affected — an area fault and a fault at your connection are reported differently.",
    "Keep fridge and freezer doors closed; a full freezer usually stays frozen longer than a half-empty one.",
    "Charge a power bank or small UPS for your card machine and phone so you can keep taking card payments.",
    "Photograph spoiled stock before discarding it and keep receipts for ice or fuel — they support your loss estimate.",
  ],
  water_interruption: [
    "Ask neighbours whether they have water to tell an area interruption from a problem at your connection.",
    "Store a few sealed containers of water for hand-washing and cleaning during interruptions.",
    "Check whether your water account is up to date — overdue accounts can lead to restrictions.",
    "Keep receipts for bottled water or other extra costs.",
  ],
  pothole: [
    "Photograph the pothole with an object for scale and note the exact position (e.g. in front of the delivery bay).",
    "Describe how it affects deliveries and customer access — this helps prioritisation.",
    "Warn suppliers and customers if it is a safety risk.",
  ],
  damaged_infrastructure: [
    "Keep a safe distance from damaged electrical infrastructure and warn others.",
    "Photograph the damage and note any pole, kiosk or asset numbers that are visible.",
  ],
  sewer: [
    "Avoid contact with sewage and keep customers away from the affected area.",
    "Photograph the overflow and note when it started; report it as a health risk.",
  ],
  other: ["Describe exactly what is wrong, where, and since when, and how it affects your trading."],
};
