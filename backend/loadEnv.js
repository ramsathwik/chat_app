import { rootDir } from "./src/utils/rootDir.js";
import path from "path";
import dotenv from "dotenv";
dotenv.config(path.resolve(rootDir, ".env"));
