import { Router } from 'express';
import authRoutes from './auth.routes';
import userRoutes from './user.routes';
import poolRoutes from './pool.routes';
import rideRoutes from './ride.routes';
import mapsRoutes from './maps.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/pools', poolRoutes);
router.use('/rides', rideRoutes);
router.use('/maps', mapsRoutes);

export default router;
