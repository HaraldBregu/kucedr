import { z } from 'zod';

export const profileSchema = z.object({
	content: z.string().trim().min(1).describe('The complete markdown file. It replaces the current file.'),
});
