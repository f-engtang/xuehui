import catalogJson from '../../data/open-catalog.json';
import {
  createReadingCatalogProvider,
  getCachedBookContent,
  loadBookContent,
  type CatalogFile,
} from './readingCatalogProvider';

export { loadBookContent, getCachedBookContent };

const { provider } = createReadingCatalogProvider(catalogJson as unknown as CatalogFile, {
  id: 'openstax',
  label: 'OpenStax 开放教材',
  licensePrefix: 'OpenStax',
  description:
    'OpenStax 是美国莱斯大学发起的开放教材项目，教材经同行评审、免费公开，采用 CC BY 4.0 或 CC BY-NC-SA 4.0 许可。学汇只接入明确标注开放许可的教材，保留英文/西班牙文原文与完整署名，解析为站内阅读课时，随应用分发，运行时不再访问境外站点。',
});

export const openStaxProvider = provider;
