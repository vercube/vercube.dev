import { Body, Controller, Post } from '@vercube/core';
import { z } from 'zod';

const NewUser = z.object({
  name: z.string().min(2),
  email: z.email(),
  age: z.number().int().min(18),
  role: z.enum(['user', 'admin']).default('user'),
});

type NewUser = z.infer<typeof NewUser>;

export const users: NewUser[] = [];

@Controller('/users')
export class UsersController {
  // Runs only with a body the schema let through, and gets what the schema returned.
  @Post('/')
  public create(@Body({ validationSchema: NewUser }) user: NewUser): { id: number } {
    return { id: users.push(user) };
  }
}
