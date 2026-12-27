import { Router } from "express";
import {
  createRubric,
  listRubrics,
} from "../controllers/rubricController.js";

const router = Router();

router.get("/", listRubrics);
router.post("/", createRubric);

export default router;
