// 07 and 07.1 are rendering instructions only. The adapter may return pixels,
// never revisions to the evidence, labels or guide recorded at identification.
export type Illustrate = (input: {
  callId: string
  model: 'gemini-nano-banana-3'
  size: 1024
  photo: Uint8Array
  prompt: string
}) => Promise<Uint8Array>

export function illustrationPrompt(scientificName: string) {
  return [
    '07.1 · Create one 1024 × 1024 semi-realistic pixel illustration of the confirmed ' +
      scientificName +
      ' in this single photograph. No text, borders, interface or added subjects.',
    'Preserve individual proportions, markings, color and the light of the scene. Keep natural head, body and eye proportions. Follow anatomy with texture. Vary outlines with local light and color and break them at highlights. Use crisp pixel steps and a soft environmental background. Let the longest side occupy about three quarters of the frame and leave space in the direction of gaze. Keep the outline legible at 104 px.',
    'Apply the first matching composition rule:',
    '1. A hooked or line-suspended fish takes priority even if partly obscured. Remove hooks, lines, bait, lure, hands, nets and packaging. Reconstruct the natural mouth, torso, pectoral, dorsal and tail fins. Show natural underwater swimming. Preserve the visible flank and markings. For a dorsal view use a three-quarter view showing head, side and tail. Never turn bait into barbels or line into fin rays. Do not apply to a freely swimming fish.',
    '2. If cropped or partially obstructed, complete the body using species anatomy and visible proportions. Remove the obstruction, extend existing textures, preserve the action and avoid extra limbs or new distinctive markings, injuries or accessories. Keep a resting dog lying down. For a partial cat face with no discernible pose only, complete in a natural seated pose.',
    '3. Otherwise preserve pose and viewing angle, including rear views and natural overlap with water.',
    'For pale animals adjust background brightness so ear tips, back and tail remain distinct. If gripping a branch, keep the same short branch angle and support each gripping foot with its toes.',
  ].join('\n')
}
