import { sharePicture } from "@/server/share";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Kachee: order from Korea and Japan, together";
export default () => sharePicture({ title: "Order from Korea and Japan, together", lines: [], art: ["bird"] });
