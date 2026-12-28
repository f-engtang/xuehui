import catalogJson from '../../data/ocw-catalog.json';
import { createReadingCatalogProvider, type CatalogFile } from './readingCatalogProvider';

const { provider } = createReadingCatalogProvider(catalogJson as unknown as CatalogFile, {
  id: 'mit-ocw',
  label: 'MIT OpenCourseWare',
  licensePrefix: 'MIT OCW',
  description:
    'MIT OpenCourseWare 是麻省理工学院公开课项目，课程材料以 CC BY-NC-SA 4.0 发布。学汇仅提取公开课程页面的英文原文（课程大纲、讲义说明、阅读与作业清单），保留逐课署名与原课程链接，解析为站内阅读课时；不含视频与图片，运行时不访问境外站点。',
});

export const mitOcwProvider = provider;
