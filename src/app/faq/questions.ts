// The questions of the FAQ. The page shows them, and search engines get the same words.
type Question = { ask: string; answer: readonly string[]; /** Shows the room with a corner missing. */ corner?: true };

export const questions: readonly Question[] = [
  {
    ask: "How exact is the sunlight?",
    answer: ["The sun stands where it would stand over your city on that day and at that hour, to about one degree. The light is then cut off by the edges of the window and by the furniture in its way.", "Clouds, trees and the house across the street are not part of it. Read it as a clear day with a free view."],
  },
  {
    ask: "Why does it warn me about a narrow way?",
    answer: ["A person needs about 60 cm (24 inches) to walk without turning sideways. The warning marks a place that has less and says how much is left there. A main way is better at 90 cm (36 inches), and a wheelchair needs at least that much."],
  },
  {
    ask: "Can I work in feet and inches?",
    answer: ["Yes. Choose them under Room, and all sizes, the plan and the PDF follow. In the United States they are there from the start. Whichever you choose, you can type a size the way you have it, for example 6' 2\", 74 in, 188 cm or 1.88 m."],
  },
  {
    ask: "My room isn’t a rectangle. Can I still plan it?",
    answer: ["Yes. Draw the rectangle around it and put a wall block where a corner is missing. The block reaches the ceiling, keeps the sun out and counts as a wall for the walkways. Sloping ceilings are not possible."],
    corner: true,
  },
  {
    ask: "Can I plan on my phone?",
    answer: ["Yes. One finger moves a piece, and beside the furniture it turns the room. Two fingers zoom. The buttons at the bottom lead to the furniture, the sizes, the sun and the list."],
  },
  {
    ask: "How do I show a room to somebody?",
    answer: ["Copy the link. The whole room is written in it, so whoever opens it gets a copy to change, and yours stays as it is. Nothing is uploaded for that, because browsers never send the part of an address after the # to a server."],
  },
  {
    ask: "Is my room saved?",
    answer: ["Yes, in this browser and without a button. The room you are working on is there when you come back, and so are the last 40 that you worked on before it.", "They are gone when you clear the data of this site. The room file is the copy that lasts."],
  },
  {
    ask: "Is the PDF to scale?",
    answer: ["Yes. The plan is drawn on A4 or US Letter at a round scale such as 1:50, or ¼ inch to the foot, and the scale is written on the page. Print it at its actual size, without “fit to page”, and lay a ruler on the bar at the bottom to be sure."],
  },
  {
    ask: "Which programs open the 3D model?",
    answer: ["Blender and most others that read GLB files. The model is in metres, and every piece is an object with its name."],
  },
  {
    ask: "Why can’t I see the room in 3D?",
    answer: ["The browser needs WebGL 2 for that, and some computers switch it off together with hardware acceleration. Turn that on in the settings of the browser and start it again. The plan, the list and the PDF work without it."],
  },
  {
    ask: "What does it cost?",
    answer: ["Nothing. There is no account, no advertising and no paid version."],
  },
];
