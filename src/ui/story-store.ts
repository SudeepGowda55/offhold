// One plain mutable store shared by the scroll story (writes) and the 3D scene (reads and eases).
export const story = {
  chapter: -1, // -1 = autonomous simulation above the story, 0..3 = story chapters (fractional while scrubbing)
};

export type SimState = { caller: string; order: number; status: string; phase: "ringing" | "answering" | "idle" };
