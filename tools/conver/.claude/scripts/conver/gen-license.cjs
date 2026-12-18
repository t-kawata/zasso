'use strict';

const fs = require('fs');
const path = require('path');

const CLAUDE_DIR = path.resolve(__dirname, '..', '..'); // .claude
const PARENT_DIR = path.resolve(CLAUDE_DIR, '..');      // .claude の親ディレクトリ

const LICENSE_GIF_FILE_NAME = 'LICENSE.gif';
const LICENSE_TXT_FILE_NAME = 'LICENSE.txt';
const README_FILE_NAME = 'README.md';

const TREE_MANIFEST_FILE_NAME = 'WORKSPACIFY-TREE-MANIFEST.json';

const OUTPUT_PATHS = {
  gif: path.join(PARENT_DIR, LICENSE_GIF_FILE_NAME),
  txt: path.join(PARENT_DIR, LICENSE_TXT_FILE_NAME),
};

const LICENSE_IMAGE_ALT =
  'PROPRIETARY & CONFIDENTIAL — ALL RIGHTS RESERVED';

const REQUIRED_PACKAGES = ['@napi-rs/canvas', 'gifenc'];

function shellQuote(value) {
  if (/^[A-Za-z0-9_./:@+=-]+$/.test(value)) return value;
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function loadRequiredDependencies(packages) {
  const loaded = {};
  const missing = [];

  for (const pkg of packages) {
    try {
      loaded[pkg] = require(pkg);
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      const isDirectMissing =
        err &&
        err.code === 'MODULE_NOT_FOUND' &&
        (msg.includes(`'${pkg}'`) || msg.includes(`"${pkg}"`));

      if (isDirectMissing) {
        missing.push(pkg);
      } else {
        throw err;
      }
    }
  }

  if (missing.length > 0) {
    const scriptPath = path.resolve(__filename);
    const cmd = `npm --prefix ${shellQuote(CLAUDE_DIR)} install ${missing.join(' ')} && node ${shellQuote(scriptPath)}`;

    console.error(`依存パッケージが不足しています。以下をそのまま実行してください:\n\n${cmd}\n`);
    process.exit(1);
  }

  return loaded;
}

let createCanvas;
let GlobalFonts;
let GIFEncoder;
let quantize;
let applyPalette;

function initializeRenderingDependencies() {
  const loaded = loadRequiredDependencies(REQUIRED_PACKAGES);
  ({ createCanvas, GlobalFonts } = loaded['@napi-rs/canvas']);
  ({ GIFEncoder, quantize, applyPalette } = loaded.gifenc);
}

// ==================== 設定 ====================
const CONFIG = {
  // GitHub README.md 本文表示幅（約 896〜980px）に最適化した横幅（px）
  width: 920,

  // 赤枠の太さ（px）
  borderWidth: 5,

  // 枠線内側の最小余白（px）
  paddingX: 32,
  paddingY: 32,

  // 色設定（#CC0000 は白背景でコントラスト比 約5.89:1 の濃い警告赤）
  backgroundColor: '#FFFFFF',
  textColor: '#CC0000',
  borderColor: '#CC0000',

  // 文字の太さ（全文字を太字）
  fontWeight: 'bold',

  // 疑似太字の線幅（px）。null = 実フォントに太字が無い場合だけ自動適用、0 = 無効
  fauxBoldWidth: null,

  // 自動フィットさせるフォントサイズ範囲（px）
  maxFontSize: 18,
  minFontSize: 12,

  // 行の高さ倍率・空行の圧縮率
  lineHeightRatio: 1.5,
  emptyLineHeightRatio: 0.65,

  // 白→赤の線形パレット色数（2の累乗: 16色 = アンチエイリアス鮮明＋超軽量）
  paletteLevels: 16,
};

// ==================== 描画・出力する文書全文 ====================
const NOTICE_TEXT = `================================================================================
PROPRIETARY & CONFIDENTIAL — ALL RIGHTS RESERVED
NOT OPEN SOURCE SOFTWARE / NO AI TRAINING, INGESTION, OR REFERENCE PERMITTED
================================================================================
Copyright (c) 株式会社ShyMe (Nantan-shi, Kyoto, Japan),
株式会社ShyNe (Nantan-shi, Kyoto, Japan), and Toshimi Kawata (川田敏巳).
All rights reserved.

This repository is strictly private and confidential. No license or right is
granted to copy, modify, implement from reference, distribute, disclose, or use
any content, code, data, formula, theory, design, or idea herein, nor to submit,
ingest, index, or reference any part of this repository with any AI, machine
learning, LLM, RAG, or automated system (explicit TDM / AI opt-out reserved).
The Japanese text below is the sole controlling and legally binding version.
================================================================================


[Private, Proprietary, Confidentiality, and Prohibited Use Terms
(All Rights Reserved)]

This repository is neither open source software (OSS) nor in the public
domain. This repository and all contents contained herein constitute private
proprietary property and strictly confidential information (which may include
trade secrets as defined in Article 2, paragraph (6) of the Unfair Competition
Prevention Act of Japan).

Article 1 (Rights Holders and Subject Matter)
1. For the purposes of these Terms, "Rights Holders" refers collectively to
   the following entities and individual (or, as applicable, the individual
   rights holder holding lawful title to each respective item of Subject
   Matter):
   (1) ShyMe K.K. (株式会社ShyMe)
       Address: Nantan-shi, Kyoto, Japan
       Corporate Number: 4130001067724
   (2) ShyNe K.K. (株式会社ShyNe)
       Address: Nantan-shi, Kyoto, Japan
       Corporate Number: 9130001080961
   (3) Toshimi Kawata (川田敏巳), in his individual capacity, Representative
       Director of both of the above corporations
   Contact: senoway.senoway@gmail.com

2. For the purposes of these Terms, "Subject Matter" means all data, files,
   source code, binaries, scripts, configuration files, documentation, images,
   audio, video, models, parameters, databases, and logs stored or recorded in
   this repository (including all branches, tags, commit histories, diffs,
   attachments, and derivatives thereof from the very first commit through the
   present and into the future), as well as all inventions, utility-model
   devices, industrial designs, mathematical formulas, algorithms, theories,
   designs, structures, specifications, ideas, know-how, technical information,
   business information, copyrighted works, and all other information and
   deliverables of any kind contained in, expressed in, or related to any of
   the foregoing.

Article 2 (Reservation of All Rights and Scope of Exceptional Permitted Use)
All copyrights (including the rights set forth in Articles 27 and 28 of the
Copyright Act of Japan), moral rights of authors, rights to obtain patents, and
all other intellectual property rights, ownership rights, and management rights
in and to the Subject Matter are fully reserved by the Rights Holders.

Use of the Subject Matter is exceptionally permitted solely to the minimum
extent necessary and exclusively under one of the following circumstances. No
other exceptions shall be granted under any circumstances:

(1) Use by the Rights Holders Themselves
    Use by ShyMe K.K. (株式会社ShyMe), ShyNe K.K. (株式会社ShyNe), or Toshimi
    Kawata (川田敏巳), Representative Director of both corporations,
    personally.

(2) Use Based on Prior Direct Written Permission
    Use strictly limited to the purposes, scope, duration, and conditions
    stated in a prior express written agreement or letter of permission
    (bearing either a printed name and seal or an identity-verifiable
    electronic signature) obtained directly from the Rights Holders (meaning
    all Rights Holders holding lawful title to the relevant Subject Matter).
    Any oral, implied, or tacit permission, as well as any sublicense granted
    through a third party, shall be completely null and void.

(3) Viewing and Reference for Personal Learning by Human Individuals with
    Authorized Viewing Access
    Viewing and reference solely for personal learning and understanding by a
    human individual who has been duly granted viewing access to this
    repository by the Rights Holders. However, such viewing and reference
    shall in no event include any copying, duplication, saving, diversion,
    reference implementation, disclosure to third parties, or reference, input,
    or similar handling by AI or automated systems as prohibited in Article 3.
    Furthermore, if a separate agreement—such as a non-disclosure agreement,
    employment agreement, or independent contractor/outsourcing agreement—
    exists with the Rights Holders and imposes stricter restrictions, such
    separate agreement shall prevail and apply.

Article 3 (Comprehensive Prohibitions)
Except as expressly permitted under Article 2(1) and (2), no person or entity
(regardless of whether for a fee or free of charge, commercial or
non-commercial, or for research, educational, hobby, or personal purposes)
shall engage in any of the following acts with respect to all or any part of
the Subject Matter:

(1) Reproduction, Storage, and Creation of Copies
    Cloning, downloading, saving locally, copying, transcribing, backing up,
    mirroring, forking, printing, photographing, taking screenshots, or
    reproducing in any other form whatsoever (excluding temporary display that
    is technically unavoidable in the course of authorized viewing).

(2) Diversion, Modification, and Reference Implementation
    Modifying, adapting, editing, translating, combining, reverse-engineering,
    decompiling, disassembling, creating derivative works, or implementing
    anything using the code, data, inventions, mathematical formulas, theories,
    designs, algorithms, structures, specifications, ideas, or know-how of the
    Subject Matter as a reference (including reference implementations,
    imitation or re-implementation purported to be a "clean-room
    implementation," and any diversion, repurposing, or misappropriation
    derived from or relying thereon).

(3) Disclosure, Publication, Distribution, and Third-Party Use
    Public transmission, making transmittable, transfer, lending, distribution,
    redistribution, sublicensing, publication, exhibition, posting, citation,
    or presentation in academic papers, articles, books, social media, videos,
    portfolios, or other repositories, as well as allowing any third party to
    view, share, or access the Subject Matter, or otherwise providing it to any
    third party.

(4) Complete Prohibition of All Reference and Use by AI and Automated Systems
    Any act of reading, loading, referencing, inputting, submitting via
    prompts, incorporating as context, indexing, vectorizing or embedding,
    summarizing, translating, explaining, analyzing, verifying, evaluating,
    constructing datasets, training (including pre-training, continued
    training, fine-tuning, reinforcement learning, etc.), or using the Subject
    Matter to generate outputs with any artificial intelligence (AI), machine
    learning, deep learning, large language model (LLM), generative AI,
    foundation model, AI agent, code completion, code review, or refactoring
    tool, retrieval-augmented generation (RAG) system, information analysis
    tool, or the like (regardless of whether cloud-based, on-premises, locally
    executed, commercial, non-commercial, or for experimental or verification
    purposes). As well as any access, retrieval, reproduction, or analysis by
    bots, crawlers, scrapers, or any other automated programs.

    The Rights Holders expressly object to, refuse, and reserve all rights
    against any AI-related use, including information analysis and text and
    data mining (TDM), on the grounds that such use falls under the proviso to
    Article 30-4 of the Copyright Act of Japan (use that would unreasonably
    prejudice the interests of the copyright owner) and other applicable
    provisions, and grant no implied or statutory license or permission
    whatsoever.

Article 4 (Confidentiality Management, Retroactive Application, and Confirmation
of Effect of These Terms)
1. This repository constitutes non-public information maintained under strict
   access controls. Any unauthorized access to or acquisition of the Subject
   Matter, as well as any use outside the authorized purpose, disclosure to
   third parties, or transmission to AI services or the like by a person who
   has been granted viewing access, may constitute a breach of confidentiality
   obligations and an act of trade secret infringement under the Unfair
   Competition Prevention Act of Japan.

2. These Terms shall apply retroactively to the very first commit (the initial
   record at the time of the repository's creation) and shall govern all
   commits, branches, tags, and the entirety of the Subject Matter added,
   modified, or deleted from the first commit onward. Furthermore, regardless
   of the actual date and time of creation or placement of this file or its
   recorded timestamp in the Git history, all rights, non-licensed status, and
   confidentiality in and to the Subject Matter have already arisen and been
   protected under the applicable laws and regulations of Japan from the time
   each item of Subject Matter was created, produced, or first recorded, and
   these Terms retroactively clarify, confirm, and declare the same.

Article 5 (Legal Measures and Damages Upon Violation)
Any person or entity that violates these Terms (including not only direct
perpetrators, but also any corporations and individuals who induced, aided,
abetted, directed, used, received, or participated in the dissemination of the
violation) must, with or without notice or demand from the Rights Holders,
immediately cease the violating conduct, completely delete and destroy all
copies, derivative works, reference implementations, notes, caches, and
removable AI input data or the like created or acquired through the violation,
and submit written certification evidencing completion thereof upon request by
the Rights Holders.

The Rights Holders will pursue all civil and criminal legal remedies and demand
damages against any violator in accordance with the laws and regulations of
Japan, including but not limited to the following:

(1) Measures under the Copyright Act
- Claims for injunctive relief and destruction or deletion of infringing
      articles, data, and the like (Article 112)
- Claims for damages and claims based on statutory presumptions of damages
      (Article 709 of the Civil Code; Article 114 of the Copyright Act)
- Claims for measures to restore reputation and similar remedies
      (Article 115)
- Criminal complaints for infringement of copyrights and related rights
      (Article 119, etc.)

(2) Measures under the Unfair Competition Prevention Act (where applicable to
    acts of trade secret infringement or similar acts stipulated in Article 2,
    paragraph (1), items (iv) through (x))
- Claims for injunctive relief and destruction or removal of articles,
      data, and the like constituting the infringement (Article 3)
- Claims for damages and claims based on statutory presumptions of damages
      (Articles 4 and 5)
- Claims for measures to restore business reputation (Article 14)
- Criminal complaints for trade secret infringement offenses and similar
      crimes (Article 21)

(3) Measures under the Civil Code
- Claims for damages for default / breach of obligation (Article 415)
- Claims for damages for tort (Article 709)

(4) Measures under the Act on Prohibition of Unauthorized Computer Access
    (Unauthorized Computer Access Act)
- Reporting to relevant authorities and filing criminal complaints for
      unauthorized access, acquisition, and similar acts

(5) Claims for injunctive relief, claims for damages, claims for measures to
    restore business reputation, and criminal complaints under the Patent Act,
    Utility Model Act, Design Act, Trademark Act, and any other applicable
    intellectual property laws and regulations (including rights to be filed or
    registered in the future)

Claims for damages under the preceding items shall include lost profits,
profits gained by the infringer, amounts equivalent to ordinary royalties or
license fees, costs incurred for investigating the violation, conducting
forensics, and preserving evidence, reasonable attorneys' fees, and all other
damages and expenses recognized under applicable law. Furthermore, the Rights
Holders will, as necessary, pursue preservative procedures such as provisional
dispositions (preliminary injunctions) and submit takedown and
account-suspension requests to relevant platforms.

Article 6 (No Warranty, Non-Waiver, Severability, and Survival)
1. The Rights Holders make no warranties whatsoever, express or implied,
   regarding the accuracy, completeness, currency, usefulness, fitness for a
   particular purpose, or non-infringement of third-party rights of the Subject
   Matter.
2. Failure by the Rights Holders to promptly enforce their rights with respect
   to any violation of these Terms shall not be construed as a waiver of such
   rights or any other rights.
3. Even if any provision of these Terms is held invalid or unenforceable by a
   court or other competent authority, the remaining provisions shall continue
   in full force and effect.
4. The prohibitions, confidentiality obligations, and liability for violations
   set forth in these Terms shall survive perpetually without limitation of
   time, even after termination of access privileges to this repository.

Article 7 (Governing Law, Jurisdiction, and Controlling Language)
1. The formation, validity, interpretation, and performance of these Terms
   shall be governed by the laws of Japan.
2. The Kyoto District Court shall have exclusive agreed jurisdiction as the
   court of first instance over any and all disputes arising out of or relating
   to these Terms or the Subject Matter; provided, however, that in the case of
   actions over which exclusive jurisdiction is stipulated by the Code of Civil
   Procedure or other laws and regulations—such as actions concerning patent
   rights, utility model rights, layout-design exploitation rights, or authors'
   rights concerning computer program works—the Osaka District Court or such
   other court vested with exclusive jurisdiction under law shall have
   exclusive agreed jurisdiction as the court of first instance.
3. The Japanese version of these Terms is the sole authentic and controlling
   text. In the event of any discrepancy or inconsistency between the Japanese
   version and any English or other language translation, the Japanese version
   shall prevail in all respects.

Date of Establishment and Record Confirmation: December 18, 2026
Rights Holders: ShyMe K.K. (株式会社ShyMe) / ShyNe K.K. (株式会社ShyNe) /
Toshimi Kawata (川田敏巳), Representative Director of Both Corporations

================================================================================
PROPRIETARY & CONFIDENTIAL — ALL RIGHTS RESERVED
NOT OPEN SOURCE SOFTWARE / NO AI TRAINING, INGESTION, OR REFERENCE PERMITTED
================================================================================
Copyright (c) 株式会社ShyMe (Nantan-shi, Kyoto, Japan),
株式会社ShyNe (Nantan-shi, Kyoto, Japan), and Toshimi Kawata (川田敏巳).
All rights reserved.

This repository is strictly private and confidential. No license or right is
granted to copy, modify, implement from reference, distribute, disclose, or use
any content, code, data, formula, theory, design, or idea herein, nor to submit,
ingest, index, or reference any part of this repository with any AI, machine
learning, LLM, RAG, or automated system (explicit TDM / AI opt-out reserved).
The Japanese text below is the sole controlling and legally binding version.
================================================================================


【非公開・専有・秘密保持および利用禁止規定（全権利留保）】

本リポジトリは、オープンソースソフトウェア（OSS）ではなく、またパブリック
ドメインにも属しません。本リポジトリおよびこれに含まれる一切の内容は、
非公開の専有財産および厳格な秘密情報（不正競争防止法第2条第6項に規定する
営業秘密を含み得ます）です。

第1条（権利者および対象物）
1. 本規定において「権利者」とは、以下の者を総称（または各対象物の正当な
   権利帰属に応じた個別権利者）とします。
   (1) 株式会社ShyMe
       所在地：日本国京都府南丹市
       法人番号：4130001067724
   (2) 株式会社ShyNe
       所在地：日本国京都府南丹市
       法人番号：9130001080961
   (3) 上記両社代表取締役 川田敏巳（Toshimi Kawata）個人
   連絡先：senoway.senoway@gmail.com

2. 本規定において「本対象物」とは、本リポジトリ（最初のコミットから現在
   および将来にわたるすべてのブランチ、タグ、コミット履歴、差分、添付物、
   およびこれらの派生物を含む）に格納または記録されているすべてのデータ、
   ファイル、ソースコード、バイナリ、スクリプト、設定ファイル、ドキュメント、
   画像、音声、動画、モデル、パラメータ、データベース、ログ、ならびに
   これらに含まれる、表現される、または関連するすべての発明、考案、意匠、
   数式、アルゴリズム、理論、設計、構造、仕様、アイデア、ノウハウ、技術情報、
   経営情報、著作物その他一切の情報および成果物をいいます。

第2条（全権利留保および例外的な利用許可範囲）
本対象物に関する著作権（著作権法第27条および第28条に規定する権利を含む）、
著作者人格権、特許を受ける権利その他一切の知的財産権、所有権および管理権は、
すべて権利者に留保されます。

本対象物の利用は、以下のいずれかに該当する場合に限り、その最小限の範囲内
においてのみ例外的に許可されます。これら以外の例外は一切設けません。

(1) 権利者本人による利用
    株式会社ShyMe、株式会社ShyNe、または両社代表取締役 川田敏巳（Toshimi
    Kawata）本人による利用。

(2) 事前の直接書面許諾に基づく利用
    権利者（当該対象物の正当な権利を有する権利者全員）から直接に、事前の
    書面（記名押印または本人確認可能な電子署名が付された契約書もしくは
    許諾書）による明示的な許諾を受けた者による、当該書面に記載された目的・
    範囲・期間・条件に厳格に限定された利用。口頭、暗黙、黙示の許諾、および
    第三者を介した再許諾は一切無効とします。

(3) 正規の閲覧権限を有する人間個人による個人的学習のための閲覧・参照
    権利者から正規に本リポジトリへの閲覧権限を付与された人間個人による、
    純粋に自身の個人的学習・理解のみを目的とした閲覧および参照。
    ただし、当該閲覧・参照には、第3条に規定する複製、写し、保存、転用、
    参考実装、第三者開示、およびAI・自動化システムによる参照・入力等は
    一切含まれません。また、権利者との間に秘密保持契約、雇用契約、業務
    委託契約その他の個別契約が存在し、より厳しい制限が課されている場合は、
    当該個別契約が優先して適用されます。

第3条（全面的な禁止事項）
第2条(1)および(2)により明示的に許可された場合を除き、何人も（有償・無償、
商用・非商用、研究・教育・趣味・個人用途の別を問わず）、本対象物の全部または
一部について、以下の行為を一切行ってはなりません。

(1) 複製・保存・写しの作成
    クローン、ダウンロード、ローカル保存、コピー、転記、バックアップ、
    ミラーリング、フォーク、印刷、撮影、スクリーンショットその他一切の
    形式による複製（正規の閲覧上技術的に不可避な一時的表示を除く）。

(2) 転用・改変・参考実装
    改変、翻案、編集、翻訳、結合、リバースエンジニアリング、逆コンパイル、
    逆アセンブル、派生物の作成、ならびに本対象物のコード、データ、発明、
    数式、理論、設計、アルゴリズム、構造、仕様、アイデアまたはノウハウを
    参考とした実装（参考実装、クリーンルーム実装と称する模倣・再実装、
    およびこれらに依拠した一切の転用・流用を含む）。

(3) 開示・公開・配布・第三者利用
    公衆送信、送信可能化、譲渡、貸与、頒布、再配布、再許諾、公開、展示、
    論文・記事・書籍・SNS・動画・ポートフォリオ・他リポジトリへの掲載や
    引用・紹介、および第三者への閲覧・共有・提供。

(4) AIおよび自動化システムによる一切の参照・利用の完全禁止
    人工知能（AI）、機械学習、深層学習、大規模言語モデル（LLM）、生成AI、
    基盤モデル、AIエージェント、コード補完・レビュー・リファクタリング
    ツール、検索拡張生成（RAG）、情報解析ツール等（クラウド型、オン
    プレミス型、ローカル実行型、商用、非商用、実験・検証用の別を問わない）
    に対し、本対象物を読込、参照、入力、プロンプト送信、コンテキスト化、
    インデックス化、ベクトル化・埋め込み（Embedding）、要約、翻訳、解説、
    解析、検証、評価、データセット構築、学習（事前学習、追加学習、ファイン
    チューニング、強化学習等）、または出力生成に利用する一切の行為。
    ならびにボット、クローラー、スクレイパーその他自動化されたプログラム
    によるアクセス、取得、複製および解析。

    権利者は、情報解析およびテキスト・データマイニング（TDM）を含む一切の
    AI関連利用について、著作権法第30条の4ただし書（著作権者の利益を不当に
    害する利用）等に該当するものとして明示的に不同意・拒絶・権利留保を行い、
    いかなる黙示的または法定の利用許諾も付与しません。

第4条（秘密管理、遡及適用および本規定の効力確認）
1. 本リポジトリは厳格なアクセス制御のもとで管理される非公開情報であり、
   権限なく本対象物へアクセス・取得する行為、および閲覧権限を付与された者が
   目的外利用・第三者開示・AIサービス等への送信を行う行為は、秘密保持義務
   違反および不正競争防止法上の営業秘密侵害行為に該当し得ます。

2. 本規定は、本リポジトリの最初のコミット（リポジトリ創設時点における
   最初の記録）に遡って、最初のコミット以降に追加・変更・削除された
   すべてのコミット、ブランチ、タグおよび本対象物の全部に適用される
   ものとします。また、本規定ファイルの実際の作成・配置またはGit履歴
   上の記録日時のいかんにかかわらず、本対象物に関する一切の権利、非許諾
   状態および秘密性は、各対象物の創作・作成・最初の記録時点から日本国の
   関係法令に基づき既に発生・保護されており、本規定はこれを遡及的に
   明確化・確認・宣言するものです。

第5条（違反時の法的措置および損害賠償）
本規定に違反した者（直接の実行者のみならず、教唆・幇助・指示・利用・受領・
拡散に関与した法人および個人を含む）は、権利者からの通知または催告の有無を
問わず、直ちに違反行為を中止し、違反により作成・取得された一切の複製物、
派生物、参考実装、メモ、キャッシュおよび除去可能なAI入力データ等を完全に
削除・廃棄するとともに、権利者の求めに応じてその完了を証明する書面を提出
しなければなりません。

権利者は、違反者に対し、日本国の法令（以下を含むがこれらに限られない）に
従い、民事上および刑事上のあらゆる法的措置ならびに損害賠償を請求します。

(1) 著作権法に基づく措置
    ・差止請求ならびに侵害物・データ等の廃棄・削除請求（第112条）
    ・損害賠償請求および損害額の推定に基づく請求（民法第709条、著作権法第114条）
    ・名誉回復等の措置請求（第115条）
    ・著作権等の侵害に対する刑事告訴（第119条等）

(2) 不正競争防止法に基づく措置（第2条第1項第4号〜第10号に規定する営業秘密
    侵害行為等に該当する場合）
    ・差止請求ならびに侵害組成物件・データ等の廃棄・除去請求（第3条）
    ・損害賠償請求および損害額の推定に基づく請求（第4条、第5条）
    ・信用回復の措置請求（第14条）
    ・営業秘密侵害罪等に対する刑事告訴（第21条）

(3) 民法に基づく措置
    ・債務不履行による損害賠償請求（第415条）
    ・不法行為による損害賠償請求（第709条）

(4) 不正アクセス行為の禁止等に関する法律（不正アクセス禁止法）に基づく措置
    ・権限なきアクセス・取得等に対する関係機関への通報および刑事告訴

(5) 特許法、実用新案法、意匠法、商標法その他適用される知的財産関係法令
    （将来出願・登録される権利を含む）に基づく差止請求、損害賠償請求、
    信用回復措置請求および刑事告訴

前各号に基づく損害賠償請求の対象には、逸失利益、侵害者が得た利益、通常の
実施料・使用料相当額、違反行為の調査・フォレンジック・証拠保全に要した
費用、弁護士費用相当額その他法令上認められる一切の損害および費用が含まれ
ます。また、権利者は必要に応じて仮処分等の保全手続および関係プラットフォーム
に対する削除・アカウント停止要請を行います。

第6条（無保証・権利不放棄・分離可能性・存続条項）
1. 権利者は、本対象物の正確性、完全性、最新性、有用性、特定目的適合性、
   および第三者の権利非侵害性について、明示または黙示を問わず一切の保証を
   行いません。
2. 権利者が本規定の違反に対して直ちに権利行使しなかった場合であっても、
   当該権利またはその他の権利を放棄したものとはみなされません。
3. 本規定の一部条項が裁判所等の判断により無効または執行不能とされた場合
   であっても、残りの条項は引き続き完全に有効に存続します。
4. 本規定に定める禁止義務、秘密保持義務および違反時の責任は、本リポジトリ
   へのアクセス権限終了後も期間の定めなく永続的に存続します。

第7条（準拠法・裁判管轄・正文）
1. 本規定の成立、効力、解釈および履行については、日本国法を準拠法とします。
2. 本規定または本対象物に関して生じる一切の紛争については、京都地方裁判所
   を第一審の専属的合意管轄裁判所とします。ただし、特許権、実用新案権、
   回路配置利用権、プログラムの著作物についての著作者の権利に関する訴え等、
   民事訴訟法その他の法令により専属管轄が定められている場合は、大阪地方
   裁判所その他法令上定められた専属管轄裁判所を第一審の専属的合意管轄裁判所
   とします。
3. 本規定は日本語を正文とし、英語その他の言語による表記との間に相違または
   矛盾が生じた場合は、すべて日本語版が優先して適用されます。

制定・記録確認日：2026年12月18日
権利者：株式会社ShyMe / 株式会社ShyNe / 両社代表取締役 川田敏巳（Toshimi Kawata）`;

// ==================== ユーティリティ ====================
function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean.split('').map((ch) => ch + ch).join('')
      : clean;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

// システム登録済みの日本語明朝体ファミリー候補（OS 標準の複数ウェイトをそのまま利用）
function getSystemMinchoFamilies() {
  return [
    // macOS（Hiragino Mincho ProN は W3 + W6 を内包）
    'Hiragino Mincho ProN',
    'ヒラギノ明朝 ProN',
    'YuMincho',
    'Toppan Bunkyu Mincho',
    'Hiragino Mincho Pro',
    // Windows
    'Yu Mincho',
    'BIZ UDMincho',
    'MS Mincho',
    'MS PMincho',
    // Linux / 共通
    'Noto Serif CJK JP',
    'Noto Serif JP',
    'Source Han Serif JP',
    'Source Han Serif',
    'IPAexMincho',
    'IPAMincho',
    'IPAex明朝',
    'IPA明朝',
    'TakaoMincho',
    'TakaoPMincho',
  ];
}

// ファイルパスから直接登録する場合の日本語明朝体候補（太字ファイルを優先）
function getFontCandidates() {
  return [
    // Linux
    '/usr/share/fonts/opentype/noto/NotoSerifCJKjp-Bold.otf',
    '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc',
    '/usr/share/fonts/truetype/noto/NotoSerifCJKjp-Bold.otf',
    '/usr/share/fonts/truetype/noto/NotoSerifCJK-Bold.ttc',
    '/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc',
    '/usr/share/fonts/opentype/noto/NotoSerifCJKjp-Regular.otf',
    '/usr/share/fonts/opentype/ipaexfont-mincho/ipaexm.ttf',
    '/usr/share/fonts/truetype/ipaexfont-mincho/ipaexm.ttf',
    '/usr/share/fonts/opentype/ipafont-mincho/ipam.ttf',
    '/usr/share/fonts/truetype/ipafont-mincho/ipam.ttf',
    '/usr/share/fonts/truetype/takao-mincho/TakaoMincho.ttf',
    // Windows（yumindb.ttf は Yu Mincho Demibold）
    'C:\\Windows\\Fonts\\yumindb.ttf',
    'C:\\Windows\\Fonts\\BIZ-UDMinchoM.ttc',
    'C:\\Windows\\Fonts\\msmincho.ttc',
    'C:\\Windows\\Fonts\\yumin.ttf',
    // macOS
    '/System/Library/Fonts/ヒラギノ明朝 ProN.ttc',
    '/System/Library/Fonts/Supplemental/Hiragino Mincho ProN.ttc',
  ];
}

function inspectFamilyWeights(familyName) {
  const target = familyName.toLowerCase();
  const families = Array.isArray(GlobalFonts.families) ? GlobalFonts.families : [];
  const entry = families.find((f) => f && String(f.family).toLowerCase() === target);
  if (!entry || !Array.isArray(entry.styles)) {
    return { hasBoldWeight: false, isBoldOnly: false };
  }
  const weights = entry.styles
    .map((s) => Number(s && s.weight))
    .filter((w) => Number.isFinite(w));
  const hasBoldWeight = weights.some((w) => w >= 600);
  const hasRegularOrLight = weights.some((w) => w < 600);
  return {
    hasBoldWeight,
    isBoldOnly: hasBoldWeight && !hasRegularOrLight,
  };
}

function isBoldOnlyFontPath(filePath) {
  const base = path.basename(filePath);
  return /(?:^|[-_.\s])(bold|semibold|demibold|heavy|black|w[6-9])(?:[-_.\s]|$)|db\.(?:ttf|otf|ttc)$/i.test(
    base
  );
}

function buildFontString(size, fontFamily, fontWeight) {
  return `${fontWeight ? `${fontWeight} ` : ''}${size}px ${fontFamily}`;
}

function buildStackWithPrimary(primaryFamily, fallbackStack) {
  const normalized = primaryFamily.toLowerCase();
  const rest = fallbackStack.filter(
    (item) => item.replace(/"/g, '').toLowerCase() !== normalized
  );
  return [`"${primaryFamily}"`, ...rest].join(', ');
}

function setupFontFamily() {
  const fallbackStack = [
    '"Hiragino Mincho ProN"',
    '"ヒラギノ明朝 ProN"',
    '"Noto Serif CJK JP"',
    '"Noto Serif JP"',
    '"YuMincho"',
    '"Yu Mincho"',
    '"BIZ UDMincho"',
    '"IPAexMincho"',
    '"IPAMincho"',
    '"TakaoMincho"',
    '"MS Mincho"',
    'serif',
  ];

  const tryRegister = (filePath, alias) => {
    if (!fs.existsSync(filePath)) return false;
    try {
      const ok = GlobalFonts.registerFromPath(filePath, alias);
      if (ok) {
        console.log(`フォント登録成功: ${filePath} (alias: ${alias})`);
        return true;
      }
    } catch (err) {
      console.warn(`フォント登録スキップ (${filePath}): ${err.message}`);
    }
    return false;
  };

  for (const family of getSystemMinchoFamilies()) {
    if (GlobalFonts.has(family)) {
      const info = inspectFamilyWeights(family);
      console.log(
        `システム明朝体を使用: ${family} (太字ウェイト: ${info.hasBoldWeight ? 'あり' : '未確認'})`
      );
      return {
        fontFamily: buildStackWithPrimary(family, fallbackStack),
        hasBoldWeight: info.hasBoldWeight,
        isBoldOnly: info.isBoldOnly,
      };
    }
  }

  for (const candidate of getFontCandidates()) {
    if (tryRegister(candidate, 'NoticeAutoFont')) {
      const info = inspectFamilyWeights('NoticeAutoFont');
      return {
        fontFamily: buildStackWithPrimary('NoticeAutoFont', fallbackStack),
        hasBoldWeight: info.hasBoldWeight,
        isBoldOnly: info.isBoldOnly || isBoldOnlyFontPath(candidate),
      };
    }
  }

  console.warn(
    '警告: 日本語明朝体フォントが見つかりませんでした。システムの serif フォントにフォールバックします。'
  );
  return {
    fontFamily: fallbackStack.join(', '),
    hasBoldWeight: false,
    isBoldOnly: false,
  };
}

// 実描画のインク量を通常 vs 太字で比較し、太字化されない単一ウェイトフォントを検出
function detectNeedsFauxBold(fontFamily, fontInfo, fontWeight) {
  if (fontInfo.isBoldOnly || fontInfo.hasBoldWeight) return false;

  const probeCanvas = createCanvas(160, 48);
  const probeCtx = probeCanvas.getContext('2d');
  const measureInk = (weight) => {
    probeCtx.fillStyle = '#FFFFFF';
    probeCtx.fillRect(0, 0, 160, 48);
    probeCtx.font = buildFontString(24, fontFamily, weight);
    probeCtx.fillStyle = '#000000';
    probeCtx.textAlign = 'left';
    probeCtx.textBaseline = 'top';
    probeCtx.fillText('永あAg', 8, 8);
    const data = probeCtx.getImageData(0, 0, 160, 48).data;
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) {
      ink += 255 - data[i];
    }
    return ink;
  };

  const normalInk = measureInk('');
  const boldInk = measureInk(fontWeight);
  if (normalInk === 0) return false;
  return boldInk / normalInk < 1.12;
}

function measureMaxWidth(ctx, lines) {
  let max = 0;
  for (const line of lines) {
    if (line.length === 0) continue;
    const w = ctx.measureText(line).width;
    if (w > max) max = w;
  }
  return max;
}

function wrapLines(ctx, lines, maxWidth) {
  const result = [];
  for (const line of lines) {
    if (line.length === 0 || ctx.measureText(line).width <= maxWidth) {
      result.push(line);
      continue;
    }
    let current = '';
    for (const ch of line) {
      const next = current + ch;
      if (current.length > 0 && ctx.measureText(next).width > maxWidth) {
        result.push(current);
        current = ch;
      } else {
        current = next;
      }
    }
    if (current.length > 0) result.push(current);
  }
  return result;
}

function selectOptimalFontSize(
  ctx,
  lines,
  fontFamily,
  fontWeight,
  maxTextWidth,
  minSize,
  maxSize
) {
  for (let size = maxSize; size >= minSize; size--) {
    ctx.font = buildFontString(size, fontFamily, fontWeight);
    const maxW = measureMaxWidth(ctx, lines);
    if (maxW <= maxTextWidth) {
      return { fontSize: size, maxLineWidth: maxW, wrapped: false };
    }
  }
  ctx.font = buildFontString(minSize, fontFamily, fontWeight);
  return {
    fontSize: minSize,
    maxLineWidth: measureMaxWidth(ctx, lines),
    wrapped: true,
  };
}

// 背景色→文字色の線形補間パレット（GIF アンチエイリアス最適化用）
function buildLinearPalette(bgRgb, fgRgb, levels) {
  const palette = [];
  for (let i = 0; i < levels; i++) {
    const t = i / (levels - 1);
    palette.push([
      Math.round(bgRgb[0] + (fgRgb[0] - bgRgb[0]) * t),
      Math.round(bgRgb[1] + (fgRgb[1] - bgRgb[1]) * t),
      Math.round(bgRgb[2] + (fgRgb[2] - bgRgb[2]) * t),
    ]);
  }
  return palette;
}

function encodeRgbaToGif(rgba, width, height, cfg) {
  const gif = GIFEncoder();

  if (cfg.textColor.toLowerCase() === cfg.borderColor.toLowerCase()) {
    // 同一色（白背景＋赤文字＋赤枠）の最適 16 色インデックス化
    const bgRgb = hexToRgb(cfg.backgroundColor);
    const fgRgb = hexToRgb(cfg.textColor);
    const palette = buildLinearPalette(bgRgb, fgRgb, cfg.paletteLevels);

    const dr = fgRgb[0] - bgRgb[0];
    const dg = fgRgb[1] - bgRgb[1];
    const db = fgRgb[2] - bgRgb[2];
    const lenSq = dr * dr + dg * dg + db * db || 1;
    const maxIdx = cfg.paletteLevels - 1;

    const pixelCount = width * height;
    const indexed = new Uint8Array(pixelCount);

    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
      const proj =
        ((rgba[p] - bgRgb[0]) * dr +
          (rgba[p + 1] - bgRgb[1]) * dg +
          (rgba[p + 2] - bgRgb[2]) * db) /
        lenSq;
      const clamped = proj <= 0 ? 0 : proj >= 1 ? 1 : proj;
      indexed[i] = Math.round(clamped * maxIdx);
    }

    gif.writeFrame(indexed, width, height, { palette });
  } else {
    // 枠線と文字色が異なる場合の汎用量子化フォールバック
    const palette = quantize(rgba, 32);
    const indexed = applyPalette(rgba, palette);
    gif.writeFrame(indexed, width, height, { palette });
  }

  gif.finish();
  return Buffer.from(gif.bytes());
}

// ==================== README.md 自動更新 ====================
function detectConverWorkspace(root) {
  return fs.existsSync(path.join(root, TREE_MANIFEST_FILE_NAME));
}

function findAncestorDirectory(startDirectory, predicate) {
  let directory = path.resolve(startDirectory);
  for (;;) {
    if (predicate(directory)) return directory;
    const parent = path.dirname(directory);
    if (parent === directory) return null;
    directory = parent;
  }
}

function findLicenseRoot(startDirectory) {
  const workspaceRoot = findAncestorDirectory(startDirectory, (directory) =>
    fs.existsSync(path.join(directory, TREE_MANIFEST_FILE_NAME))
  );
  if (workspaceRoot !== null) return workspaceRoot;
  return findAncestorDirectory(startDirectory, (directory) =>
    fs.existsSync(
      path.join(directory, '.claude', 'scripts', 'conver', 'gen-license.cjs')
    )
  );
}

function readWorkspacePackagePaths(root) {
  const manifestPath = path.join(root, TREE_MANIFEST_FILE_NAME);
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Cannot read ${manifestPath}: ${reason}`);
  }

  const packages = manifest && manifest.workspace && manifest.workspace.packages;
  if (!Array.isArray(packages)) {
    throw new Error(
      `Cannot read ${manifestPath}: workspace.packages must be an array`
    );
  }

  return packages.map((entry, index) => {
    if (!entry || typeof entry.path !== 'string' || entry.path.trim() === '') {
      throw new Error(
        `Cannot read ${manifestPath}: workspace.packages[${index}].path must be a non-empty string`
      );
    }
    return entry.path;
  });
}

function isInsideDirectory(root, candidate) {
  const relative = path.relative(root, candidate);
  return (
    relative === '' ||
    (relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
}

function resolvePackageDirectory(root, packagePath) {
  const resolved = path.resolve(root, packagePath);
  return isInsideDirectory(root, resolved) ? resolved : null;
}

function collectReadmeTargets(root) {
  const resolvedRoot = path.resolve(root);
  const targets = [
    {
      kind: 'workspace',
      directory: resolvedRoot,
      readmePath: path.join(resolvedRoot, README_FILE_NAME),
    },
  ];
  if (!detectConverWorkspace(resolvedRoot)) return targets;

  const seenDirectories = new Set([resolvedRoot]);
  for (const packagePath of readWorkspacePackagePaths(resolvedRoot)) {
    const directory = resolvePackageDirectory(resolvedRoot, packagePath);
    if (directory === null) {
      console.warn(`スキップ: ワークスペース外のパッケージパス: ${packagePath}`);
      continue;
    }
    if (seenDirectories.has(directory)) continue;
    if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) {
      console.warn(`スキップ: パッケージディレクトリが存在しません: ${directory}`);
      continue;
    }
    seenDirectories.add(directory);
    targets.push({
      kind: 'package',
      directory,
      readmePath: path.join(directory, README_FILE_NAME),
    });
  }
  return targets;
}

function toMarkdownHref(fromDirectory, targetPath) {
  const relative = path.relative(fromDirectory, targetPath).split(path.sep).join('/');
  return relative.startsWith('../') ? relative : `./${relative}`;
}

function buildLicenseLinks(root, readmeDirectory) {
  return {
    gifHref: toMarkdownHref(
      readmeDirectory,
      path.join(root, LICENSE_GIF_FILE_NAME)
    ),
    txtHref: toMarkdownHref(
      readmeDirectory,
      path.join(root, LICENSE_TXT_FILE_NAME)
    ),
  };
}

function upsertLicenseHeader(content, { gifHref, txtHref }) {
  const raw = String(content);
  const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : '';
  const body = raw.slice(bom.length);
  const eol = body.includes('\r\n') ? '\r\n' : '\n';

  const expectedGifLine = `![${LICENSE_IMAGE_ALT}](${gifHref})`;
  const expectedTxtLine = `[${LICENSE_TXT_FILE_NAME}](${txtHref})`;
  const header = `${expectedGifLine}${eol}${eol}${expectedTxtLine}`;

  const gifRe = /^!\[[^\]]*\]\(\s*<?(?:\.{1,2}\/)*LICENSE\.gif>?\s*\)$/;
  const txtRe = /^\[[^\]]*\]\(\s*<?(?:\.{1,2}\/)*LICENSE\.txt>?\s*\)$/;

  const lineParts = body.match(/[^\r\n]*\r?\n|[^\r\n]+/g) || [];
  let idx = 0;
  while (idx < lineParts.length && lineParts[idx].trim() === '') {
    idx++;
  }

  const gifLines = [];
  const txtLines = [];
  let scan = idx;
  while (scan < lineParts.length) {
    const trimmed = lineParts[scan].trim();
    if (trimmed === '') {
      scan++;
      continue;
    }
    if (gifRe.test(trimmed)) {
      gifLines.push({ index: scan, line: trimmed });
      scan++;
      continue;
    }
    if (txtRe.test(trimmed)) {
      txtLines.push({ index: scan, line: trimmed });
      scan++;
      continue;
    }
    break;
  }

  const hasExactHeader =
    idx === 0 &&
    gifLines.length === 1 &&
    txtLines.length === 1 &&
    gifLines[0].line === expectedGifLine &&
    txtLines[0].line === expectedTxtLine &&
    gifLines[0].index < txtLines[0].index;
  if (hasExactHeader) {
    return { content: raw, changed: false };
  }

  const hasExistingHeader = gifLines.length > 0 || txtLines.length > 0;
  const restIdx = hasExistingHeader ? scan : idx;
  const rest = lineParts.slice(restIdx).join('');
  const updated = rest
    ? `${bom}${header}${eol}${eol}${rest}`
    : `${bom}${header}${eol}`;

  return { content: updated, changed: true };
}

function checkLicenseHeaderAtTop(content, { gifHref, txtHref }) {
  const raw = String(content);
  const body = raw.startsWith('\uFEFF') ? raw.slice(1) : raw;
  const lines = body.split(/\r?\n/);
  const expectedGifLine = `![${LICENSE_IMAGE_ALT}](${gifHref})`;
  const expectedTxtLine = `[${LICENSE_TXT_FILE_NAME}](${txtHref})`;
  return (
    lines[0] === expectedGifLine &&
    lines[1] === '' &&
    lines[2] === expectedTxtLine
  );
}

function licenseHeaderStatus(readmePath, content, options = {}) {
  const resolvedReadme = path.resolve(readmePath);
  const readmeDirectory = path.dirname(resolvedReadme);
  const licenseRoot = options.licenseRoot
    ? path.resolve(options.licenseRoot)
    : findLicenseRoot(readmeDirectory);
  if (licenseRoot === null) {
    return {
      ok: false,
      reason: 'conver license root not found in ancestors',
      root: null,
    };
  }
  const links = buildLicenseLinks(licenseRoot, readmeDirectory);
  const assetsPresent =
    fs.existsSync(path.join(licenseRoot, LICENSE_GIF_FILE_NAME)) &&
    fs.existsSync(path.join(licenseRoot, LICENSE_TXT_FILE_NAME));
  const headerPresent = checkLicenseHeaderAtTop(content, links);
  const ok = assetsPresent && headerPresent;
  let reason = null;
  if (!assetsPresent) reason = 'license artifacts are missing';
  else if (!headerPresent) reason = 'license header is missing or not at the top';
  return {
    ok,
    reason,
    root: licenseRoot,
    ...links,
  };
}

function stampLicenseOnReadme(readmePath, content, options = {}) {
  const resolvedReadme = path.resolve(readmePath);
  const readmeDirectory = path.dirname(resolvedReadme);
  const licenseRoot = options.licenseRoot
    ? path.resolve(options.licenseRoot)
    : findLicenseRoot(readmeDirectory);
  if (licenseRoot === null) {
    throw new Error(
      `Cannot determine license root for ${resolvedReadme}: no ${TREE_MANIFEST_FILE_NAME} or conver harness found in its ancestors`
    );
  }

  ensureLicenseArtifacts(licenseRoot);
  const links = buildLicenseLinks(licenseRoot, readmeDirectory);
  const next = upsertLicenseHeader(content, links).content;
  if (!checkLicenseHeaderAtTop(next, links)) {
    throw new Error(
      `Failed to place the license header at the top of ${resolvedReadme}`
    );
  }
  return next;
}

function updateReadme(
  readmePath,
  links = {
    gifHref: `./${LICENSE_GIF_FILE_NAME}`,
    txtHref: `./${LICENSE_TXT_FILE_NAME}`,
  }
) {
  if (!fs.existsSync(readmePath)) {
    const { content } = upsertLicenseHeader('', links);
    fs.writeFileSync(readmePath, content, 'utf8');
    console.log(`作成完了: ${readmePath}`);
    return;
  }

  const raw = fs.readFileSync(readmePath, 'utf8');
  const result = upsertLicenseHeader(raw, links);
  if (!result.changed) {
    console.log(`更新不要: ${readmePath}（最上部に LICENSE.gif と LICENSE.txt が設置済み）`);
    return;
  }

  fs.writeFileSync(readmePath, result.content, 'utf8');
  console.log(`更新完了: ${readmePath}`);
}

function updateWorkspaceReadmes(root) {
  const resolvedRoot = path.resolve(root);
  const targets = collectReadmeTargets(resolvedRoot);
  for (const target of targets) {
    const links = buildLicenseLinks(resolvedRoot, target.directory);
    updateReadme(target.readmePath, links);
  }
  return targets.map((target) => target.readmePath);
}

// ==================== メイン処理 ====================
function generateLicenseArtifacts(root) {
  initializeRenderingDependencies();
  const fontInfo = setupFontFamily();
  const { fontFamily } = fontInfo;
  const isBoldRequest = CONFIG.fontWeight === 'bold' || Number(CONFIG.fontWeight) >= 600;
  const autoFauxBold =
    CONFIG.fauxBoldWidth === null && isBoldRequest
      ? detectNeedsFauxBold(fontFamily, fontInfo, CONFIG.fontWeight)
      : false;

  const rawLines = NOTICE_TEXT.split('\n');

  // 計測用ダミーキャンバス
  const measureCanvas = createCanvas(16, 16);
  const measureCtx = measureCanvas.getContext('2d');

  const maxTextWidth = CONFIG.width - CONFIG.borderWidth * 2 - CONFIG.paddingX * 2;
  const preliminaryStroke =
    typeof CONFIG.fauxBoldWidth === 'number' && CONFIG.fauxBoldWidth > 0
      ? CONFIG.fauxBoldWidth
      : autoFauxBold
        ? Math.max(0.5, CONFIG.maxFontSize * 0.04)
        : 0;

  const fit = selectOptimalFontSize(
    measureCtx,
    rawLines,
    fontFamily,
    CONFIG.fontWeight,
    maxTextWidth - preliminaryStroke,
    CONFIG.minFontSize,
    CONFIG.maxFontSize
  );

  const fauxBoldWidth =
    typeof CONFIG.fauxBoldWidth === 'number' && CONFIG.fauxBoldWidth > 0
      ? CONFIG.fauxBoldWidth
      : autoFauxBold
        ? Math.max(0.5, fit.fontSize * 0.04)
        : 0;

  measureCtx.font = buildFontString(fit.fontSize, fontFamily, CONFIG.fontWeight);
  const lines = fit.wrapped
    ? wrapLines(measureCtx, rawLines, maxTextWidth - fauxBoldWidth)
    : rawLines;
  const finalMaxLineWidth = measureMaxWidth(measureCtx, lines);

  const lineHeight = Math.round(fit.fontSize * CONFIG.lineHeightRatio);
  const emptyLineHeight = Math.round(lineHeight * CONFIG.emptyLineHeightRatio);

  let contentHeight = 0;
  for (const line of lines) {
    contentHeight += line.length === 0 ? emptyLineHeight : lineHeight;
  }

  const canvasWidth = CONFIG.width;
  const canvasHeight = contentHeight + CONFIG.paddingY * 2 + CONFIG.borderWidth * 2;

  // 左揃え（インデント維持）のまま文書ブロックを左右中央に配置
  const minX = CONFIG.borderWidth + CONFIG.paddingX;
  const textStartX = Math.max(
    minX,
    Math.floor((canvasWidth - (finalMaxLineWidth + fauxBoldWidth)) / 2)
  );

  console.log(`レイアウト計算完了:`);
  console.log(
    `  フォントサイズ : ${fit.fontSize}px (太さ: ${CONFIG.fontWeight} / 行間: ${lineHeight}px / 空行: ${emptyLineHeight}px)`
  );
  console.log(
    `  太字方式       : ${fauxBoldWidth > 0 ? `疑似太字 (stroke: ${fauxBoldWidth.toFixed(2)}px)` : '実フォント太字'}`
  );
  console.log(`  最大行幅       : ${finalMaxLineWidth.toFixed(1)}px / 描画上限: ${maxTextWidth}px`);
  console.log(`  総行数         : ${lines.length}行`);
  console.log(`  画像サイズ     : ${canvasWidth} x ${canvasHeight} px (赤枠: ${CONFIG.borderWidth}px)`);

  // 本描画
  const canvas = createCanvas(canvasWidth, canvasHeight);
  const ctx = canvas.getContext('2d');

  // 白背景で全面塗りつぶし
  ctx.fillStyle = CONFIG.backgroundColor;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // 太い赤枠を正確に 5px で描画
  const b = CONFIG.borderWidth;
  ctx.fillStyle = CONFIG.borderColor;
  ctx.fillRect(0, 0, canvasWidth, b);
  ctx.fillRect(0, canvasHeight - b, canvasWidth, b);
  ctx.fillRect(0, 0, b, canvasHeight);
  ctx.fillRect(canvasWidth - b, 0, b, canvasHeight);

  // 本文描画（太字・赤字）
  ctx.font = buildFontString(fit.fontSize, fontFamily, CONFIG.fontWeight);
  ctx.fillStyle = CONFIG.textColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  if (fauxBoldWidth > 0) {
    ctx.strokeStyle = CONFIG.textColor;
    ctx.lineWidth = fauxBoldWidth;
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
  }

  let y = CONFIG.borderWidth + CONFIG.paddingY;
  for (const line of lines) {
    if (line.length === 0) {
      y += emptyLineHeight;
      continue;
    }
    if (fauxBoldWidth > 0) {
      ctx.strokeText(line, textStartX, y);
    }
    ctx.fillText(line, textStartX, y);
    y += lineHeight;
  }

  // 1. root/LICENSE.gif を出力
  const resolvedRoot = path.resolve(root);
  const gifPath = path.join(resolvedRoot, LICENSE_GIF_FILE_NAME);
  const txtPath = path.join(resolvedRoot, LICENSE_TXT_FILE_NAME);
  const rgba = ctx.getImageData(0, 0, canvasWidth, canvasHeight).data;
  const gifBuffer = encodeRgbaToGif(rgba, canvasWidth, canvasHeight, CONFIG);
  fs.writeFileSync(gifPath, gifBuffer);
  console.log(`生成完了: ${gifPath} (${(gifBuffer.length / 1024).toFixed(1)} KB)`);

  // 2. root/LICENSE.txt を出力
  fs.writeFileSync(txtPath, `${NOTICE_TEXT}\n`, 'utf8');
  console.log(`生成完了: ${txtPath}`);

  return { gifPath, txtPath };
}

function hasGifSignature(filePath) {
  let descriptor;
  try {
    if (!fs.statSync(filePath).isFile() || fs.statSync(filePath).size < 6) {
      return false;
    }
    const header = Buffer.alloc(6);
    descriptor = fs.openSync(filePath, 'r');
    const bytesRead = fs.readSync(descriptor, header, 0, 6, 0);
    if (bytesRead !== 6) return false;
    const signature = header.toString('ascii');
    return signature === 'GIF87a' || signature === 'GIF89a';
  } catch {
    return false;
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
  }
}

function hasCurrentNoticeText(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8') === `${NOTICE_TEXT}\n`;
  } catch {
    return false;
  }
}

function ensureLicenseArtifacts(root) {
  const resolvedRoot = path.resolve(root);
  const gifPath = path.join(resolvedRoot, LICENSE_GIF_FILE_NAME);
  const txtPath = path.join(resolvedRoot, LICENSE_TXT_FILE_NAME);
  if (hasGifSignature(gifPath) && hasCurrentNoticeText(txtPath)) {
    return { generated: false, gifPath, txtPath };
  }
  generateLicenseArtifacts(resolvedRoot);
  return { generated: true, gifPath, txtPath };
}

function main() {
  generateLicenseArtifacts(PARENT_DIR);
  // workspace root と全パッケージの README.md 最上部に画像とリンクを自動設置
  updateWorkspaceReadmes(PARENT_DIR);
}

module.exports = {
  NOTICE_TEXT,
  buildLicenseLinks,
  checkLicenseHeaderAtTop,
  collectReadmeTargets,
  detectConverWorkspace,
  ensureLicenseArtifacts,
  findLicenseRoot,
  generateLicenseArtifacts,
  licenseHeaderStatus,
  stampLicenseOnReadme,
  upsertLicenseHeader,
  updateReadme,
  updateWorkspaceReadmes,
};

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
