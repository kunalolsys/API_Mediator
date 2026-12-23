import { Router } from "express";
import {
  getPolicy,
  getResources,
  postMediate,
  postMediateBatch,
  postExecute,
} from "../controllers/mediateController.js";

export const mediateRoutes = Router();

mediateRoutes.get("/policy", getPolicy);
mediateRoutes.get("/resources", getResources);
mediateRoutes.post("/mediate", postMediate);
mediateRoutes.post("/mediate/batch", postMediateBatch);
mediateRoutes.post("/execute", postExecute);
