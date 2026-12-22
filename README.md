# Kairos · 骑行补给

**出发前安排好补给，骑行时交给手表。**

用 Kairos 安排沿途喝水、吃胶和其他补给。把计划导入 Apple Watch 后，打开手表自带的「体能训练」，就能在记录骑行的同时按里程接收提醒。

**[打开 Kairos](https://kairos-2rm.pages.dev/)** · [补给计算器](https://kairos-2rm.pages.dev/calculator) · 无需注册或安装 Kairos App

[![骑行预演中，码表显示海拔 498 米，路牌在 31.6 公里处提示「爬坡前吃胶」](docs/assets/screenshots/rides/ride-wide.webp)](https://kairos-2rm.pages.dev/)

## 把第一份计划带上手表

1. **确定全程。** 首次打开就能编辑 75 公里的示例计划。它自带模拟海拔，切到「云上沙盘」就能看到沿途起伏和坡度。想从空白开始，点计划名旁的铅笔，依次选「新建」「手动填写」，设置日期和全程。手动编排无需路书。
2. **标出补给点。** 选好里程，点「＋补给」或「在此补给」，确认手表提醒后装入。试用示例时，点「沿途补给」里 31.6 公里的能量胶，把「吃胶」改成「爬坡前吃胶」。修改或删除一站，其他站的里程保持不变。
3. **下载并导入。** 在 iPhone 上用 Safari 点「下载训练」，从下载列表打开 `.workout` 文件，在「健身」中添加到手表。出发时，在手表的「体能训练」中核对计划并开始骑行。

水和能量胶有默认提示，其他食物可以自定义名称和提醒。里程可用米或公里输入。想在出发时收到提醒，就在 **0 公里** 加一站。过了最后一站还能继续骑。

## 一份计划，九种骑行视图

点右上角的调色板切换视图，当前里程和补给安排都会保留。试着在沙盘上点一站，再切到骑行预演，看看提醒怎样变成路边的指示牌。

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/ride.webp" width="280" alt="一体把前的路牌显示第 2 站，31.6 公里爬坡前吃胶"><br><strong>骑行预演</strong><br>路牌提醒</td>
    <td align="center" width="33%"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/screenshots/rides/water.webp"><img src="docs/assets/screenshots/rides/pit.webp" width="280" alt="装车台依次演示装水、倒水、封胶和撕胶，口袋里的补给随操作增减"></picture><br><strong>装车台</strong><br>装水撕胶</td>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/atlas.webp" width="280" alt="示例路线沿着推算地形穿过山脊，底部罗盘指向东北，选中 31.6 公里能量胶"><br><strong>云上沙盘</strong><br>地形与旋转罗盘</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/trail.webp" width="280" alt="骑手沿海拔曲线前行，远处是晨光下的山林"><br><strong>沿途</strong><br>晨光夕照</td>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/rhythm.webp" width="280" alt="深色海拔图上的水壶和能量胶随里程排列"><br><strong>节奏</strong><br>立体曲线</td>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/journal.webp" width="280" alt="纸质等高线地图上依次标出五站，第二站被圈出"><br><strong>路书</strong><br>局部放大</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/pocket.webp" width="280" alt="两只水壶之间展开一支能量胶，标签显示当前提醒"><br><strong>口袋补给</strong><br>拨动换站</td>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/precision.webp" width="280" alt="里程旋钮中央显示调整步长，两侧是加减按钮"><br><strong>精密刻度</strong><br>旋钮微调</td>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/score.webp" width="280" alt="磁带机下方用不同颜色的按键标出水和能量胶"><br><strong>里程乐谱</strong><br>按站回放</td>
  </tr>
</table>

九种视图共用同一套补给动作。选空位，向上拖动水壶、能量胶或标签即可装入。选已有站点，向右拖动可以倒掉水、撕开能量胶或摘下标签。松手前拖回可取消，也可以点下方的动作按钮。最近一次添加、修改或移除都能撤销。

在**云上沙盘**里点路线选里程，单指拖动平移，双指或加减按钮以画面中心缩放。横拖底部罗盘旋转，竖拖调俯角，放大后也一样。点「全景」复位。切到「海拔」可沿剖面拖动，缺少海拔的区间只显示里程轴。**路书**纸图也可以放大、平移。骑环线时，点两张图上的「起点」或「终点」就能分别选中出发和抵达里程。

选一条带坐标的国内路书，沙盘会根据当地地形逐步细化。全景、中景由本站提供，放大后按需向 [Mapterhorn](https://mapterhorn.com/attribution/) 请求近景。分块编号能反映大致区域，请求不带完整轨迹、计划或登录令牌。网络不佳时保留已加载的地形，或按路书海拔推算。75 km 示例没有地理坐标，显示示意路线。沙盘会放大地形起伏，海拔和坡度读数仍取自路书或标明的模拟数据。

**骑行预演**仍可用下方的距离尺。图中使用示例路线和补给。手表按实际骑行的累计距离提醒，绕路可能改变收到提醒的地点。

## 用路线自动生成补给

先在「个人档案」填写体重和功能阈值功率（FTP），在「我的能量胶」里记下每支的碳水含量。点计划名，选择有海拔数据的路书和本次能量胶，再点「自动生成」。

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/methods.webp" width="280" alt="计划面板选中山林环线和柑橘能量胶，提供手动填写与自动生成两种方式"><br><strong>选择路线</strong></td>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/generator.webp" width="280" alt="选择耐力强度后显示预计移动用时和每小时碳水目标"><br><strong>调整强度</strong></td>
    <td align="center" width="33%"><img src="docs/assets/screenshots/rides/preview.webp" width="280" alt="在海拔图和补给清单中核对里程，再保存为新计划"><br><strong>预览补给</strong></td>
  </tr>
</table>

没有路书也可以打开[补给计算器](https://kairos-2rm.pages.dev/calculator)，分段填写距离和坡度，试算移动用时、速度和补给点。试算时可以手填每支碳水含量。选好自己的能量胶，核对预览后点「保存为新计划」，原计划保持不变。

## 计划库与本机数据

- 在**计划库**里可以切换、复制或删除计划。点右上角的历史图标，可以把导出过的版本另存为新计划。删除计划后，导出历史仍保留。
- 数据只保存在**当前浏览器**。换设备、换浏览器或清除网站数据后，不会自动恢复。新版统一使用 IndexedDB，首次打开从 75 km 示例开始。旧版数据不迁移、不删除，iGPSPORT 需要重新连接。
- 点右上角人像 → **设置与说明 → 本机存储**，可以查看用量。达到 160 MB 会显示提醒，应用数据上限为 **200 MB**。如果保存时空间不足，点「去清理」，勾选不需要的导出历史、计划或临时数据，确认删除后点「返回重试」，再保存一次。
- 沙盘地形缓存在这 200 MB 内最多占 12 MB。空间紧张时优先清除旧地形，也可在「临时数据」中单独清理，计划与路书保留。
- 需要路书时，可用密码或 App 扫码连接 **iGPSPORT 中国站**。密码直接发给 iGPSPORT，浏览器保存连接令牌，可在「路线库」中断开。

## 导入与兼容性

- 计划日期仅用于本机整理，不会自动排程。导出历史只记录下载请求或系统分享，网页无法确认手表是否收到训练。修改后请重新导入并在手表上核对。
- 浏览器支持系统分享时，也可以点右上角的人像，在「设置与说明」里选「通过系统分享导入」。从主屏幕打开后若停在文件预览，可返回 Safari 下载。
- 训练导入需要支持训练文件的 iPhone 和 Apple Watch。安卓浏览器可以编排计划，暂不支持导入华为手表。

[界面设计](docs/design.md) · [补给模型](docs/fueling-model.md) · [Web 开发与验证](docs/web-file-sharing.md) · [部署说明](docs/cloudflare-pages.md)
