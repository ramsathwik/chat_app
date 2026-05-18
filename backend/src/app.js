import express from "express";
import path from "path";
const app = express();
import http from "http";
import { Server } from "socket.io";

import { setUp } from "./utils/setupIo.js";
export const server = http.createServer(app);
const io = new Server(server);
setUp(io);

import { healthcheck } from "./controllers/heathcheck.controller.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import cookieParser from "cookie-parser";

import logger from "./utils/logger.js";
import morgan from "morgan";

//routes
import authRouter from "./routes/auth.routes.js";
import conversationRouter from "./routes/conversation.routes.js";
import groupRouter from "./routes/group.routes.js";
import messageRouter from "./routes/message.routes.js";
import requestRouter from "./routes/request.routes.js";

//Io setup

io.on("connection", (socket) => {
  console.log("new user connected");
  socket.on("setup", ({ userId, conversationIds }) => {
    socket.join(userId);
    conversationIds.forEach((id) => {
      socket.join(id);
    });
  });
});

const morganFormat = ":method :url :status :response-time ms";

app.use(
  morgan(morganFormat, {
    stream: {
      write: (message) => {
        const logObject = {
          method: message.split(" ")[0],
          url: message.split(" ")[1],
          status: message.split(" ")[2],
          responsetime: message.split(" ")[3],
        };
        logger.info(JSON.stringify(logObject));
      },
    },
  }),
);

app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.resolve("public")));
app.get("/", (req, res) => {
  res.sendFile(path.resolve("public/index.html"));
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/conversation", conversationRouter);
app.use("/api/v1/group", groupRouter);
app.use("/api/v1/message", messageRouter);
app.use("/api/v1/request", requestRouter);

app.get("/api/v1/healthcheck", healthcheck);

app.use(errorHandler);
