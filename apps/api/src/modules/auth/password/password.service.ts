import argon2 from 'argon2';

export interface PasswordHashOptions {
  memoryCostKiB: number;
  iterations: number;
  parallelism: number;
}

export async function hashPassword(
  password: string,
  options: PasswordHashOptions,
): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: options.memoryCostKiB,
    timeCost: options.iterations,
    parallelism: options.parallelism,
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}
