import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { rideController } from '../controllers/ride.controller';

const router = Router();

router.post('/request', authenticate, (req, res, next) => rideController.requestRide(req, res, next));
router.put('/:rideId/cancel', authenticate, (req, res, next) => rideController.cancelRide(req, res, next));

export default router;
