// Pictures of a room as PNG: the drawing, or the view in 3D.
import { picture as pack } from "@/kit";
import type { Camera } from "@/scene/camera";
import type { Picture } from "@/scene/painter";
import { painter } from "@/scene/painter";
import { lettersFor, set } from "./letters";
import type { Sheet } from "./sheet";

/** Draws a sheet at `scale` pixels for one centimetre of the room. */
export async function sheetPicture({ box, marks }: Sheet, scale: number, background: string): Promise<Blob> {
  await lettersFor(marks.map((one) => (one.type === "text" ? one.text : "")));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(box.w * scale);
  canvas.height = Math.round(box.d * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.translate(-box.x, -box.y);
  for (const mark of marks) {
    context.save();
    if (mark.type === "path") {
      const { d, at, fill, stroke, width = 1, dash } = mark;
      if (at) {
        context.translate(at[0], at[1]);
        context.rotate((at[2] * Math.PI) / 180);
      }
      const shape = new Path2D(d);
      if (fill) {
        context.fillStyle = fill;
        context.fill(shape);
      }
      if (stroke) {
        context.strokeStyle = stroke;
        context.lineWidth = width;
        context.setLineDash(dash ? [...dash] : []);
        context.stroke(shape);
      }
    } else {
      context.translate(mark.x, mark.y);
      context.rotate(((mark.turn ?? 0) * Math.PI) / 180);
      // Letters are set large and shrunk, because very small ones are spaced badly.
      context.scale(mark.size / 64, mark.size / 64);
      set(context, 64, mark.bold);
      context.textAlign = "center";
      context.fillStyle = mark.color;
      context.fillText(mark.text, 0, 0);
    }
    context.restore();
  }
  return pack(canvas);
}

/** Paints a view of the room on a coloured ground. `make` gives the camera for a size. Null when the browser can't draw in 3D, or not at the moment. */
export async function roomPicture(make: (width: number, height: number) => { camera: Camera; picture: Omit<Picture, "camera"> }, size: { width: number; height: number }, background: string, type = "image/png"): Promise<Blob | null> {
  const brush = await painter();
  if (!brush) return null;
  const { camera, picture } = make(size.width, size.height);
  const scene = document.createElement("canvas");
  if (!brush.paint(scene, { ...picture, camera }, 1)) return null;
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = background;
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(scene, 0, 0);
  return pack(canvas, type, 0.92);
}
