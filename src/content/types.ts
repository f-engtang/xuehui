import type { Course } from '../types';

/**
 * 内容源适配器接口。
 *
 * 合规底线：
 * 1. 只接入官方开放接口、明确允许嵌入/直链播放的内容，或自有/已授权内容；
 * 2. 不抓取、不破解防盗链、不整站镜像境外站点；
 * 3. 所有课程必须能在应用内播放，不跳转外部网站。
 */
export interface ContentProvider {
  id: string;
  /** 展示给用户的内容源名称 */
  label: string;
  /** 内容来源类型：bundled=内置示例，official-api=官方接口，licensed=授权内容 */
  kind: 'bundled' | 'official-api' | 'licensed';
  /** 是否启用；未完成授权校验的适配器必须保持 false */
  enabled: boolean;
  description: string;
  listCourses(): Course[];
  getCourse(id: string): Course | undefined;
}
