import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

export const dynamic = 'force-dynamic';

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
};

function getCandidateUploadDirs(): string[] {
  const dirs: string[] = [];
  const cwd = process.cwd();

  if (process.env.DATA_DIR) {
    dirs.push(path.join(process.env.DATA_DIR, 'uploads'));
  }

  // Standard root locations
  dirs.push(path.join(cwd, 'data', 'uploads'));
  dirs.push(path.join(cwd, 'public', 'uploads'));
  dirs.push(path.join(cwd, '.next', 'standalone', 'public', 'uploads'));

  // If running from .next/standalone as cwd, check parent root too
  const parentRoot = path.resolve(cwd, '..', '..');
  dirs.push(path.join(parentRoot, 'data', 'uploads'));
  dirs.push(path.join(parentRoot, 'public', 'uploads'));

  return Array.from(new Set(dirs));
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await context.params;
    if (!segments || segments.length === 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    // Prevent directory traversal
    if (segments.some(s => s === '..' || s.includes('\\') || s.includes('/'))) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }

    const candidates = getCandidateUploadDirs();
    let foundPath: string | null = null;

    for (const baseDir of candidates) {
      const target = path.join(baseDir, ...segments);
      if (target.startsWith(baseDir) && fs.existsSync(target) && fs.statSync(target).isFile()) {
        foundPath = target;
        break;
      }
    }

    if (!foundPath) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const ext = path.extname(foundPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const fileBuffer = fs.readFileSync(/*turbopackIgnore: true*/ foundPath);

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (err: any) {
    console.error('GET /api/uploads error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
