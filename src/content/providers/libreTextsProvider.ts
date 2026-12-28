import catalogJson from '../../data/libretexts-catalog.json';
import { createReadingCatalogProvider, type CatalogFile } from './readingCatalogProvider';

const { provider } = createReadingCatalogProvider(catalogJson as unknown as CatalogFile, {
  id: 'libretexts',
  label: 'Chemistry LibreTexts',
  licensePrefix: 'LibreTexts',
  description:
    'Chemistry LibreTexts 是开放化学教材库。学汇通过公开 API 逐页核验 Creative Commons 许可标签，仅收录 CC BY / CC BY-NC-SA 页面，提取英文文字正文并保留逐书署名与原文链接，解析为站内阅读课时；不含视频与图片，运行时不访问境外站点。',
});

export const libreTextsProvider = provider;
