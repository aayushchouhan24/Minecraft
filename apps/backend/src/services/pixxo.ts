import Pixxo from '@sarangkale66/pixxo-sdk-node';
import fs from 'fs';

let pixxoInstance: Pixxo | null = null;

export function getPixxo(): Pixxo {
  if (!pixxoInstance) {
    if (!process.env.PIXXO_EMAIL || !process.env.PIXXO_PASSWORD) {
      console.warn('⚠️ PIXXO_EMAIL or PIXXO_PASSWORD not set. Pixxo uploads will fail.');
    }
    pixxoInstance = new Pixxo({
      email: process.env.PIXXO_EMAIL || '',
      password: process.env.PIXXO_PASSWORD || '',
    });
  }
  return pixxoInstance;
}

export async function uploadToPixxo(filePath: string, fileName: string, folder: string) {
  const pixxo = getPixxo();
  
  try {
    const fileBuffer = fs.readFileSync(filePath);
    const result = await pixxo.upload({
      file: fileBuffer,
      fileName,
      folder,
    });
    
    return result;
  } catch (error) {
    console.error('Pixxo upload failed:', error);
    throw error;
  } finally {
    // Clean up local temp file after upload attempt
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
}
