import multer from "multer";
import path from "path";
import { rootDir } from "../utils/rootDir.js";
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(rootDir, "public", "images"));
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + "-" + Math.floor(Math.random() * 1e9);
    const extName = path.extname(file.originalname);
    cb(null, `${uniqueName}-${file.fieldname}${extName}`);
  },
});

export const upload = multer({ storage });
