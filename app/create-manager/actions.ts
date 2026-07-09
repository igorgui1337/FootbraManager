'use server';

import prisma from '../../lib/prisma';
import { redirect } from 'next/navigation';

export async function submitManager(formData: FormData) {
  const firstName = formData.get('firstName') as string;
  const lastName = formData.get('lastName') as string;
  const nickname = formData.get('nickname') as string;
  const gender = formData.get('gender') as string;
  const nationality = formData.get('nationality') as string;
  const birthDate = formData.get('birthDate') as string;
  const avatarUrl = formData.get('avatarUrl') as string;
  const teamIdStr = formData.get('teamId') as string;
  const teamId = parseInt(teamIdStr, 10);

  // Se já existir, remove o antigo
  const existing = await prisma.manager.findUnique({ where: { teamId } });
  if (existing) {
    await prisma.manager.delete({ where: { teamId } });
  }

  await prisma.manager.create({
    data: {
      firstName,
      lastName,
      nickname,
      gender,
      nationality,
      birthDate: new Date(birthDate),
      avatarUrl,
      teamId
    }
  });

  redirect(`/team/${teamId}`);
}
