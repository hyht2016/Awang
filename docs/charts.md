# 图表集成（ECharts for 微信小程序）

## 推荐方案
使用官方适配的 `echarts-for-weixin`（包含 `ec-canvas` 组件和 `echarts.js`）。优点：原生 Canvas 渲染、API 与 Web 版一致。

## 集成步骤
1) 获取代码  
   - 方式 A：从 GitHub 仓库 `ecomfe/echarts-for-weixin` 下载 `ec-canvas` 目录与 `echarts.min.js`。  
   - 方式 B：微信开发者工具菜单「工具」→「构建 npm」后，将 `echarts` 依赖按官方指引配置到小程序端。
2) 放置路径  
   - 将 `ec-canvas` 目录和 `echarts.js` 放到项目根（或 `miniprogram/`）下，例如：`/ec-canvas/echarts.js`，`/ec-canvas/ec-canvas.js|wxml|json|wxss`。  
   - 如果你使用本仓库的 `scaffold/`，可放置到 `scaffold/ec-canvas/`，并在相关页面 json 中引用。
3) 页面引用（示例）
   - 在 `pages/charts/index.json` 添加：  
     ```json
     {
       "usingComponents": {
         "ec-canvas": "/ec-canvas/ec-canvas"
       },
       "navigationBarTitleText": "图表"
     }
     ```
   - 在 `pages/charts/index.wxml` 使用组件：  
     ```xml
     <ec-canvas id="chart" canvas-id="chartCanvas" ec="{{ec}}" />
     ```
4) 页面逻辑（示例 TypeScript）
   ```typescript
   import * as echarts from '../../ec-canvas/echarts'; // 路径按实际
   import { storage } from '../../services/storage';

   function buildOption() {
     const entries = storage.getEntries().filter(e => !e.deleted);
     const dates = Array.from(new Set(entries.map(e => e.date))).sort();
     const expense = dates.map(d => entries.filter(e => e.date === d && e.type === 'expense').reduce((s,e)=>s+e.amount,0));
     const income = dates.map(d => entries.filter(e => e.date === d && e.type === 'income').reduce((s,e)=>s+e.amount,0));
     return {
       tooltip: { trigger: 'axis' },
       legend: { data: ['支出','收入'] },
       xAxis: { type: 'category', data: dates },
       yAxis: { type: 'value' },
       series: [
         { name: '支出', type: 'bar', data: expense },
         { name: '收入', type: 'bar', data: income }
       ]
     };
   }

   Page({
     data: { ec: { lazyLoad: true } },
     onReady() {
       // 需要在 wxml 中给 ec-canvas 绑定 id="chart"
       const comp = this.selectComponent('#chart');
       comp.init((canvas, width, height, dpr) => {
         const chart = echarts.init(canvas, null, { width, height, devicePixelRatio: dpr });
         canvas.setChart(chart);
         chart.setOption(buildOption());
         return chart;
       });
     }
   });
   ```
5) 构建与预览  
   - 如果使用 npm 方式，需在微信开发者工具执行「构建 npm」。  
   - 确保 `app.json` 或页面 json 的路径与实际文件一致。

## 注意事项
- ECharts 文件体积较大，建议按需裁剪或开启分包放置图表页。
- 小程序基础库需支持 `Canvas 2D`（基础库 2.9.0+），推荐开启新版运行时。
- 数据量大时可做降采样或分段加载。

## 迁移到现有 scaffold 的提示
- 已在 `scaffold/` 下预置占位目录 `ec-canvas/`（带占位组件和 README）。  
- 请用官方 `echarts-for-weixin` 的 `ec-canvas` 全量覆盖该目录，并放入 `echarts.js`。  
- `scaffold/pages/charts` 已完成引用与示例代码，替换后在微信开发者工具即可渲染真实图表。
