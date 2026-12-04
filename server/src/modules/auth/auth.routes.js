import express from "express";
import { googleAuth, logOut } from "./auth.controller.js";
import isAuth from "../../middlewares/auth.middleware.js";

const authRouter = express.Router();

authRouter.post("/google", googleAuth);
authRouter.post("/logout", isAuth, logOut);

export default authRouter;
