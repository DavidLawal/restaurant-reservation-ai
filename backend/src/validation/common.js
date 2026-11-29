import { z } from "zod";

export const idSchema = z.object({
    id: z.coerce.number().int().positive(),
});

// Zod 4 runs .refine() even when a field has already failed.
// Spread this into a refine's options so it only runs when every field is valid.
export const onlyWhenFieldsValid = {
    when: (payload) => payload.issues.length === 0,
};
