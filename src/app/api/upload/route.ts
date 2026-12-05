import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';

function resolvePersistentUploadsRoot(): string {
  if (process.env.DATA_DIR) {
    return path.join(process.env.DATA_DIR, 'uploads');
  }
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('.next', 'standalone'))) {
    return path.join(path.resolve(cwd, '..', '..'), 'data', 'uploads');
  }
  return path.join(cwd, 'data', 'uploads');
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ success: false, error: 'ไม่พบไฟล์ที่อัปโหลด' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const requestedFolder = (formData.get('folder') as string) || '';
    const allowedFolders = new Set(['qr', 'shirts', 'cups', 'slips']);
    const folder = allowedFolders.has(requestedFolder) ? requestedFolder : 'slips';

    const safeFilename = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;

    // 1. Save to persistent data/uploads/<folder> (outside .next, survives deploys/rebuilds)
    const persistentDir = path.join(/*turbopackIgnore: true*/ resolvePersistentUploadsRoot(), folder);
    if (!fs.existsSync(/*turbopackIgnore: true*/ persistentDir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ persistentDir, { recursive: true });
    }
    fs.writeFileSync(/*turbopackIgnore: true*/ path.join(persistentDir, safeFilename), buffer);

    // 2. Also mirror to public/uploads/<folder> for compatibility
    try {
      const publicDir = path.join(process.cwd(), 'public', 'uploads', folder);
      if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir, { recursive: true });
      }
      fs.writeFileSync(path.join(publicDir, safeFilename), buffer);
    } catch {
      // Ignore secondary mirror errors
    }

    // Serve via /api/uploads/... so Next.js standalone / Plesk Nginx always serves newly uploaded files immediately
    const fileUrl = `/api/uploads/${folder}/${safeFilename}`;

    return NextResponse.json({
      success: true,
      url: fileUrl
    });
  } catch (err: any) {
    console.error('File upload error:', err);
    return NextResponse.json({ success: false, error: 'อัปโหลดไฟล์ล้มเหลว' }, { status: 500 });
  }
}
