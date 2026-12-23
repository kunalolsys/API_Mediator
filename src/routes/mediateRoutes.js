import { Router } from "express";
import {
  getHealth,
  getPolicy,
  getResources,
  postMediate,
  postMediateBatch,
  postExecute,
} from "../controllers/mediateController.js";

const router = Router();
router.get("/health", getHealth);
router.get("/policy", getPolicy);
router.get("/resources", getResources);
router.post("/mediate", postMediate);
router.post("/mediate/batch", postMediateBatch);
router.post("/execute", postExecute);

export default router;
