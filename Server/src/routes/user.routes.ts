import { Router } from 'express';
import { authenticate, authenticateStrict } from '../middleware/auth';
import { userController } from '../controllers/user.controller';

const router = Router();

router.get('/profile', authenticate, (req, res, next) => userController.getProfile(req, res, next));
router.put('/profile', authenticateStrict, (req, res, next) => userController.updateProfile(req, res, next));
router.put('/gender-preference', authenticateStrict, (req, res, next) => userController.setGenderPreference(req, res, next));

router.delete('/account', authenticateStrict, (req, res, next) => userController.deleteAccount(req, res, next));

export default router;