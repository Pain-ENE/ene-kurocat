export function mischiefPrompt(breed: string, name: string, folder: string, english: boolean): string {
  const id = JSON.stringify(breed), label = JSON.stringify(name), dir = JSON.stringify(folder);
  if (english) return `Create and install a Mischief Mode art pack for my ENE-KuroCat desktop pet. The selected skin is ${label}, ID ${id}. Use that skin's actual appearance and palette as your reference. Keep its face, markings, clothing, silhouette and proportions consistent across all four illustrations. Use its own paws or hands.

Write the assets into this directory on this computer (create it if needed): ${dir}
1. press.png — front-facing close-up, cheek and paw or palm pressed gently against the glass. The bottom of the image meets the bottom of the display.
2. cling.png — head just above the bottom of the screen, fingers or paws curled over an imaginary horizontal rim. Align the grip near the lower edge.
3. peek.png — peeking in FROM THE LEFT, looking toward the center. Place the gripping paw at the left edge. The app mirrors it on the right.
4. stretch.png — side view, body lowered, front paws extended in a comfortable cat stretch. The baseline rests near the pet's usual desk position.

Use tightly cropped transparent PNG or animated WebP with the same filename stem, about 768–1200 px on the long side, at most 8 MiB per file. WebP takes priority over PNG. Use one format per action. The app supplies entry, movement and exit for still images. Keep micro-animation gentle if using WebP. Omit backgrounds, painted screens, borders and text. Each image should remain readable at 120 px. Back up files before replacing them and preserve the skin's standard keyboard/mouse rig.

Check the final art for mismatched faces, detached limbs, extra fingers and clipped hair. Test all four with the active skin under Interaction → Mischief Mode. If the kurocat MCP is available, use get_settings and trigger_action with mischief_press, mischief_cling, mischief_peek, and mischief_stretch after enabling mischiefMode. Return the installed paths and what you verified. No app rebuild is required.`;
  return `请为我的 ENE-KuroCat 桌宠制作并安装一套「捣蛋猫」动作包。当前皮肤是 ${label}，皮肤 ID 为 ${id}。先看这个皮肤的实际形象，保持它自己的脸型、花纹、服饰、配色和头身比。用角色自己的手或爪，四张图要像同一个伙伴。

在这台电脑创建并使用以下目录：${dir}
1. press.png：正面近景，脸颊和手掌或爪垫轻轻贴住玻璃。画面下缘接显示器底边。
2. cling.png：双手或双爪扒住下方边框，头从下方冒出，指节落在图的下沿。
3. peek.png：角色从屏幕左侧探入，朝右偷看，扶边的爪贴左缘。程序会镜像到右边。
4. stretch.png：侧身像猫一样放低上身、向前伸爪伸懒腰，底部是桌面支撑线。

使用紧凑裁边的透明 PNG 或同名的动态 WebP，建议长边 768–1200 像素，每个文件最多 8 MiB。同动作优先读取 WebP，只留一种格式。静图自带出场、运动和退场，动态 WebP 可补眨眼等轻微动作。保持背景透明，不画边框、屏幕或文字，缩到 120 像素也能认出动作。替换已有素材前先备份，保留该皮肤原本的打字和握鼠动作。

审查四张图的人物一致性、手指方向、肢体连接及发梢裁切；在「互动 → 捣蛋猫模式」下逐项试演。若已连接 kurocat MCP，可先用 get_settings 确认当前皮肤，开启 mischiefMode 后，用 trigger_action 分别测试 mischief_press、mischief_cling、mischief_peek、mischief_stretch。最后告诉我安装路径和实测结果。无需重新编译应用。`;
}
