export const guide = {
  kind: "Space planning",
  input: "JSON",
  output: "PDF, PNG, JSON",
  steps: [
    "Enter the room dimensions or start with a furnished layout.",
    "Drag furniture into position and rotate pieces in the floor plan.",
    "Check the 3D view. Save the plan for later or export a copy to share.",
  ],
  question: "Are the dimensions exact?",
  answer:
    "The drawing follows your measurements. Check clearances and real furniture dimensions before buying.",
} as const;
