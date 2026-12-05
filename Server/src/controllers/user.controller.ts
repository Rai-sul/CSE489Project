import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import { supabaseAdmin } from '../config/supabase';
import { errorResponse, successResponse, unauthorizedResponse } from '../utils/response';

const UpdateProfileSchema = z.object({
  full_name: z.string().min(2).max(100).optional(),
  phone: z.string().min(6).max(20).optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  gender_preference: z.enum(['FEMALE_ONLY', 'ANY']).optional(),
});

export class UserController {
  async getProfile(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return unauthorizedResponse(res, 'Authentication required');
      }

      let { data: user, error } = await supabaseAdmin
        .from('users')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) throw error;

      if (!user) {
        const { data: createdUser, error: createError } = await supabaseAdmin
          .from('users')
          .insert({ id: userId })
          .select()
          .single();
        if (createError) throw createError;
        user = createdUser;
      }

      successResponse(res, {
        user,
        requires_gender_preference: user.gender === 'FEMALE' && !user.gender_preference,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return unauthorizedResponse(res, 'Authentication required');
      }

      const parsed = UpdateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        return errorResponse(res, 'VALIDATION_ERROR', 'Invalid request data', 400, parsed.error.issues);
      }
      if (Object.keys(parsed.data).length === 0) {
        return errorResponse(res, 'NO_UPDATES', 'No valid fields to update', 400);
      }

      const { data: currentUser, error: profileError } = await supabaseAdmin
        .from('users')
        .select('gender, gender_preference')
        .eq('id', userId)
        .single();
      if (profileError) throw profileError;

      const gender = parsed.data.gender ?? currentUser.gender;
      const preference = parsed.data.gender_preference ?? currentUser.gender_preference;
      if (preference === 'FEMALE_ONLY' && gender !== 'FEMALE') {
        return errorResponse(res, 'INVALID_PREFERENCE', 'Only female users can select FEMALE_ONLY', 400);
      }

      const { data: user, error } = await supabaseAdmin
        .from('users')
        .update({ ...parsed.data, updated_at: new Date().toISOString() })
        .eq('id', userId)
        .select()
        .single();
      if (error) throw error;

      successResponse(res, { user });
    } catch (error) {
      next(error);
    }
  }
}

export const userController = new UserController();
