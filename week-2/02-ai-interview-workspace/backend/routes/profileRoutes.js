import { Router } from "express";
import {
  createProfile,
  getProfiles,
} from "../controllers/profileController.js";
import {
  getProfileReviews,
  getProfilePracticeSets,
} from "../controllers/practiceController.js";

const router = Router();

router.post("/", createProfile);
router.get("/", getProfiles);
router.get("/:id/reviews", getProfileReviews);
router.get("/:id/practice-sets", getProfilePracticeSets);

export default router;
