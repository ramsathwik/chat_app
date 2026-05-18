import "../loadEnv.js";
import { server } from "./app.js";
import { connectDb } from "./config/db.js";

const PORT = process.env.PORT;

connectDb()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`server is listening at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.log(err);
  });
