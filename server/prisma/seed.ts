/**
 * Seed script - safe, repeatable, and free of any real personal data.
 *
 *   npm run db:seed
 *
 * It inserts:
 *   1. the original MindMate quote library
 *   2. the audio catalogue (availability is resolved from disk at read time)
 *   3. optionally, a clearly-labelled demo account with its own invented data
 *
 * The demo account is only created outside production and can be disabled with
 * SEED_DEMO_USER=false. No real student information is ever used.
 */
import { prisma } from '../src/lib/prisma';
import { hashPassword } from '../src/services/password.service';
import { env } from '../src/config/env';

interface SeedQuote {
  text: string;
  category: string;
}

/**
 * Every quote below was written for this project (isOriginal = true) or is left
 * unattributed on purpose. No attributions are invented for real people.
 */
const QUOTES: SeedQuote[] = [
  { text: 'Small steps still move you forward.', category: 'persistence' },
  { text: 'You do not have to do everything today.', category: 'rest' },
  { text: 'Progress can be quiet.', category: 'persistence' },
  { text: 'Start where you are, with what you have.', category: 'new-beginnings' },
  { text: 'One page, one idea, one step at a time.', category: 'focus' },
  { text: 'Rest is part of a sustainable rhythm.', category: 'rest' },
  { text: 'Your pace is allowed to be different.', category: 'patience' },
  { text: 'Being confused is the first stage of understanding.', category: 'patience' },
  { text: 'A short session still counts as a session.', category: 'gentle-start' },
  { text: 'You are allowed to begin badly.', category: 'gentle-start' },
  { text: 'Understanding arrives in pieces, not all at once.', category: 'patience' },
  { text: 'The point is to learn it, not to already know it.', category: 'confidence' },
  { text: 'Mistakes are information, not verdicts.', category: 'confidence' },
  { text: 'Focus is a habit you practise, not a talent you have.', category: 'focus' },
  { text: 'Closing the wrong thing is still progress.', category: 'focus' },
  { text: 'Ask the question you think is too simple.', category: 'confidence' },
  { text: 'Tomorrow is a perfectly good place to continue.', category: 'new-beginnings' },
  { text: 'You can change the plan; the plan cannot change you.', category: 'patience' },
  { text: 'Ten quiet minutes beat an hour of dread.', category: 'gentle-start' },
  { text: 'Doing something badly is how anything gets done first.', category: 'new-beginnings' },
  { text: 'Re-reading feels like studying. Recalling actually is.', category: 'focus' },
  { text: 'Not every day is a study day, and that is allowed.', category: 'rest' },
  { text: 'The work you did yesterday is still yours.', category: 'persistence' },
  { text: 'You can be tired and still be making progress.', category: 'rest' },
  { text: 'Slowness is not the same as stopping.', category: 'persistence' },
  { text: 'Finish one thing before opening the next.', category: 'focus' },
  { text: 'Uncertainty is uncomfortable, not dangerous.', category: 'confidence' },
  { text: 'Every subject is easier the second time through.', category: 'patience' },
  { text: 'Begin again as many times as you need to.', category: 'new-beginnings' },
  { text: 'A plan is a guess you are allowed to revise.', category: 'gentle-start' },
];

interface SeedTrack {
  slug: string;
  title: string;
  category: string;
  filePath: string | null;
  sourceType: 'local' | 'remote' | 'pending';
  description: string;
  durationSeconds: number | null;
  license: string;
  attribution: string;
  sortOrder: number;
}

/**
 * The bundled soundscapes are generated tone and noise loops shipped with the
 * app. When a file is missing the API marks the track unavailable rather than
 * pretending it plays - see README → Audio assets.
 */
const TRACKS: SeedTrack[] = [
  {
    slug: 'lofi-quiet-pages',
    title: 'Quiet Pages',
    category: 'lofi',
    filePath: 'lofi-quiet-pages.wav',
    sourceType: 'local',
    description: 'Warm lo-fi chords with a slow, unobtrusive pulse.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 1,
  },
  {
    slug: 'piano-morning-light',
    title: 'Morning Light',
    category: 'piano',
    filePath: 'piano-morning-light.wav',
    sourceType: 'local',
    description: 'Soft, unhurried piano notes.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 2,
  },
  {
    slug: 'piano-study-room',
    title: 'Study Room',
    category: 'piano',
    filePath: 'piano-study-room.wav',
    sourceType: 'local',
    description: 'A slow chord progression for long reading sessions.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 3,
  },
  {
    slug: 'rain-on-window',
    title: 'Rain on a Window',
    category: 'rain',
    filePath: 'rain-on-window.wav',
    sourceType: 'local',
    description: 'Close, steady rain without thunder.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 4,
  },
  {
    slug: 'rain-distant',
    title: 'Distant Rain',
    category: 'rain',
    filePath: 'rain-distant.wav',
    sourceType: 'local',
    description: 'Rain heard from another room.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 5,
  },
  {
    slug: 'forest-birdsong',
    title: 'Forest Birdsong',
    category: 'forest',
    filePath: 'forest-birdsong.wav',
    sourceType: 'local',
    description: 'A soft woodland bed with occasional birds.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 6,
  },
  {
    slug: 'ocean-waves',
    title: 'Ocean Waves',
    category: 'ocean',
    filePath: 'ocean-waves.wav',
    sourceType: 'local',
    description: 'Slow waves arriving and receding.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 7,
  },
  {
    slug: 'fireplace-crackle',
    title: 'Fireplace',
    category: 'fireplace',
    filePath: 'fireplace-crackle.wav',
    sourceType: 'local',
    description: 'Low fire with gentle crackles.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 8,
  },
  {
    slug: 'white-noise-soft',
    title: 'Soft White Noise',
    category: 'white-noise',
    filePath: 'white-noise-soft.wav',
    sourceType: 'local',
    description: 'Even, unfiltered noise for masking background sound.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 9,
  },
  {
    slug: 'brown-noise',
    title: 'Brown Noise',
    category: 'brown-noise',
    filePath: 'brown-noise.wav',
    sourceType: 'local',
    description: 'Deeper, softer noise - easier on the ears than white.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 10,
  },
  {
    slug: 'instrumental-drift',
    title: 'Slow Drift',
    category: 'instrumental',
    filePath: 'instrumental-drift.wav',
    sourceType: 'local',
    description: 'Gentle instrumental pads with no melody to follow.',
    durationSeconds: 20,
    license: 'Generated for MindMate AI - CC0 / public domain',
    attribution: 'MindMate AI',
    sortOrder: 11,
  },
  {
    slug: 'study-room-ambience',
    title: 'Library Room Tone',
    category: 'ambience',
    filePath: null,
    sourceType: 'pending',
    description:
      'Placeholder entry: wanted a very subtle room tone here. Add a licensed file to enable it, or use Quiet Library.',
    durationSeconds: null,
    license: 'Awaiting a licensed audio file',
    attribution: '',
    sortOrder: 12,
  },
];

async function seedQuotes() {
  let created = 0;
  for (const quote of QUOTES) {
    const existing = await prisma.quote.findFirst({ where: { text: quote.text } });
    if (existing) {
      await prisma.quote.update({
        where: { id: existing.id },
        data: { category: quote.category, isOriginal: true, active: true },
      });
      continue;
    }
    await prisma.quote.create({
      data: { text: quote.text, category: quote.category, isOriginal: true, author: null, active: true },
    });
    created += 1;
  }
  return { total: QUOTES.length, created };
}

async function seedTracks() {
  for (const track of TRACKS) {
    await prisma.audioTrack.upsert({
      where: { slug: track.slug },
      create: {
        slug: track.slug,
        title: track.title,
        category: track.category,
        sourceType: track.sourceType,
        filePath: track.filePath,
        description: track.description,
        durationSeconds: track.durationSeconds,
        license: track.license,
        attribution: track.attribution,
        sortOrder: track.sortOrder,
        // Availability is recalculated from the filesystem on every API read.
        available: false,
      },
      update: {
        title: track.title,
        category: track.category,
        sourceType: track.sourceType,
        filePath: track.filePath,
        description: track.description,
        durationSeconds: track.durationSeconds,
        license: track.license,
        attribution: track.attribution,
        sortOrder: track.sortOrder,
      },
    });
  }
  return { total: TRACKS.length };
}

async function seedDemoUser() {
  const email = 'demo@mindmate.local';
  const password = 'StudyCalm2026';

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { created: false, email, password };
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      email,
      name: 'Sam (demo)',
      passwordHash,
      emailVerified: true,
      onboardingCompleted: true,
      educationLevel: 'university',
      subjects: ['Biology', 'Statistics'],
      preferences: {
        create: {
          theme: 'system',
          textSize: 'md',
          preferredStudyMinutes: 25,
          preferredAudioCategory: 'lofi',
          dailyStudyGoalMinutes: 60,
        },
      },
    },
    select: { id: true },
  });

  const now = Date.now();
  const tasks = [
    { title: 'Cell respiration - active recall', subject: 'Biology', dueInDays: 0, minutes: 25, status: 'todo', priority: 'high' },
    { title: 'Statistics problem set 4', subject: 'Statistics', dueInDays: 2, minutes: 45, status: 'in_progress', priority: 'normal' },
    { title: 'Make flashcards for mitosis', subject: 'Biology', dueInDays: 4, minutes: 20, status: 'todo', priority: 'low' },
    { title: 'Read chapter 6 summary', subject: 'Statistics', dueInDays: -2, minutes: 30, status: 'todo', priority: 'normal' },
  ] as const;

  for (const task of tasks) {
    await prisma.studyTask.create({
      data: {
        userId: user.id,
        title: task.title,
        subject: task.subject,
        dueDate: new Date(now + task.dueInDays * 86_400_000),
        estimatedMinutes: task.minutes,
        priority: task.priority,
        status: task.status,
      },
    });
  }

  // A believable history so the progress page has something real to show.
  for (let dayOffset = 9; dayOffset >= 0; dayOffset -= 1) {
    if (dayOffset % 3 === 2) continue; // Some days were rest days - deliberately.
    const startedAt = new Date(now - dayOffset * 86_400_000 - 3 * 3_600_000);
    const minutes = 15 + ((dayOffset * 7) % 30);
    await prisma.studySession.create({
      data: {
        userId: user.id,
        subject: dayOffset % 2 === 0 ? 'Biology' : 'Statistics',
        startedAt,
        endedAt: new Date(startedAt.getTime() + minutes * 60_000),
        plannedMinutes: 25,
        actualMinutes: minutes,
        status: 'completed',
        completionConfirmed: true,
        focusRating: 3 + (dayOffset % 3),
      },
    });
  }

  const moods = ['focused', 'calm', 'tired', 'stressed', 'neutral'] as const;
  for (let index = 0; index < 5; index += 1) {
    await prisma.moodEntry.create({
      data: {
        userId: user.id,
        mood: moods[index]!,
        note: index === 3 ? 'Big deadline coming up. Trying to keep it in perspective.' : null,
        helpfulActivity: index === 3 ? 'break' : null,
        createdAt: new Date(now - index * 86_400_000),
      },
    });
  }

  await prisma.savedMaterial.create({
    data: {
      userId: user.id,
      type: 'summary',
      title: 'Cell respiration - key points',
      subject: 'Biology',
      content: [
        '## Overview',
        'Cellular respiration releases energy from glucose in a series of small, controlled steps.',
        '',
        '## Key points',
        '- Glycolysis happens in the cytoplasm and needs no oxygen.',
        '- The Krebs cycle and oxidative phosphorylation happen in the mitochondria.',
        '- ATP is the usable currency; the rest of the energy becomes heat.',
        '',
        '## Check yourself',
        'Why does the process happen in steps rather than one big reaction?',
      ].join('\n'),
      tags: ['bio', 'exam'],
    },
  });

  await prisma.savedMaterial.create({
    data: {
      userId: user.id,
      type: 'flashcards',
      title: 'Statistics - hypothesis testing',
      subject: 'Statistics',
      content: 'Four cards on null hypotheses, p-values, significance level and Type I errors.',
      tags: ['stats'],
      data: {
        cards: [
          { front: 'What is a null hypothesis?', back: 'The default assumption that there is no effect or no difference.' },
          { front: 'What does a p-value tell you?', back: 'How likely the observed result is if the null hypothesis were true.' },
          { front: 'What is the significance level?', back: 'The threshold you chose in advance for rejecting the null hypothesis.' },
          { front: 'What is a Type I error?', back: 'Rejecting a true null hypothesis - a false positive.' },
        ],
      } as never,
    },
  });

  const conversation = await prisma.aIConversation.create({
    data: {
      userId: user.id,
      title: 'Why does respiration need oxygen?',
      mode: 'explain',
      subject: 'Biology',
      level: 'university',
    },
  });

  await prisma.aIMessage.createMany({
    data: [
      { conversationId: conversation.id, role: 'user', content: 'Why does respiration need oxygen?' },
      {
        conversationId: conversation.id,
        role: 'assistant',
        content:
          'Oxygen is the final electron acceptor at the end of the electron transport chain. Without it the chain ' +
          'backs up, NADH cannot be re-oxidised, and the Krebs cycle stops. Glycolysis can continue briefly, which ' +
          'is why you can sprint before you are truly out of breath.',
        provider: 'seed',
        model: 'seed',
        isDemo: false,
      },
    ],
  });

  const quote = await prisma.quote.findFirst({ orderBy: { id: 'asc' } });
  if (quote) {
    await prisma.favouriteQuote.create({ data: { userId: user.id, quoteId: quote.id } });
  }

  const track = await prisma.audioTrack.findUnique({ where: { slug: 'rain-on-window' } });
  if (track) {
    await prisma.favouriteTrack.create({ data: { userId: user.id, trackId: track.id } });
    await prisma.recentTrack.create({ data: { userId: user.id, trackId: track.id } });
  }

  return { created: true, email, password };
}

async function main() {
  console.log('\nSeeding MindMate AI…\n');

  const quotes = await seedQuotes();
  console.log(`  ✓ quotes        ${quotes.total} in library (${quotes.created} new)`);

  const tracks = await seedTracks();
  console.log(`  ✓ audio tracks  ${tracks.total} in catalogue`);

  if (env.isProduction) {
    console.log('  · demo account  skipped (NODE_ENV=production)');
  } else if (process.env.SEED_DEMO_USER === 'false') {
    console.log('  · demo account  skipped (SEED_DEMO_USER=false)');
  } else {
    const demo = await seedDemoUser();
    console.log(
      `  ✓ demo account  ${demo.email} / ${demo.password}${demo.created ? '' : ' (already existed - left untouched)'}`,
    );
  }

  console.log('\nDone. Start the API with `npm run dev`.\n');
}

main()
  .catch((error) => {
    console.error('\nSeed failed:\n', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
