import { Request, Response, NextFunction } from 'express';
import { z, ZodSchema } from 'zod';

import { errorResponse } from '../utils/response';

export const GenderPreferenceEnum = z.enum(['FEMALE_ONLY', 'ANY']);
export const VehicleTypeEnum = z.enum(['CAR', 'CNG']);

export const CreatePoolSchema = z.object({
  ride_id: z.string().uuid().optional(),
  pickup_lat: z.number().min(-90).max(90),
  pickup_lng: z.number().min(-180).max(180),
  pickup_address: z.string().max(500).optional(),
  pickup_name: z.string().max(200).optional(),
  destination_lat: z.number().min(-90).max(90),
  destination_lng: z.number().min(-180).max(180),
  destination_address: z.string().max(500).optional(),
  destination_name: z.string().max(200).optional(),
  vehicle_type: VehicleTypeEnum,
  gender_restriction: GenderPreferenceEnum.optional().default('ANY'),
});

export const JoinPoolSchema = z.object({
  ride_id: z.string().uuid(),
});

export const SearchPoolsSchema = z.object({
  pickup_lat: z.string().transform((value) => parseFloat(value)).pipe(z.number().min(-90).max(90)),
  pickup_lng: z.string().transform((value) => parseFloat(value)).pipe(z.number().min(-180).max(180)),
  dropoff_lat: z.string().transform((value) => parseFloat(value)).pipe(z.number().min(-90).max(90)),
  dropoff_lng: z.string().transform((value) => parseFloat(value)).pipe(z.number().min(-180).max(180)),
  vehicle_type: VehicleTypeEnum,
  gender_restriction: GenderPreferenceEnum.optional().default('ANY'),
});

export const PoolIdParamSchema = z.object({
  poolId: z.string().uuid(),
});

export function validate<T>(schema: ZodSchema<T>, source: 'body' | 'query' | 'params' = 'body') {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = source === 'body' ? req.body : source === 'query' ? req.query : req.params;
      const result = schema.safeParse(data);

      if (!result.success) {
        const errors = result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
          code: issue.code,
        }));

        return errorResponse(res, 'VALIDATION_ERROR', 'Invalid request data', 400, errors);
      }

      if (source === 'body') {
        req.body = result.data;
      } else if (source === 'query') {
        (req as any).validatedQuery = result.data;
      } else {
        (req as any).validatedParams = result.data;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
