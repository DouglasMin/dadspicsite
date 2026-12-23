export interface NewsItem {
    id: string;
    title: string;
    source: string;
    date: string;
    url: string;
    description?: string;
    thumbnailUrl?: string;
    /** 세로 인물 사진. 얼굴이 잘리지 않게 전체를 보여준다 */
    isPortrait?: boolean;
}

// 뉴스 데이터 - 최신 기사가 맨 위에 오도록 추가하세요
export const newsItems: NewsItem[] = [
    {
        id: '2',
        title: '"국내 혈액종양내과 권위자" 민유홍 교수 제주한라병원서 진료',
        source: '제민일보',
        date: '2026.02.03',
        url: 'https://www.jemin.com/news/articleView.html?idxno=833131',
        description: '세브란스병원에서 혈액내과 교수로 재직한 민유홍 교수가 제주한라병원에서 진료를 시작했다는 소식',
        thumbnailUrl: 'https://cdn.jemin.com/news/thumbnail/202602/833131_420665_4042_v150.jpg',
        isPortrait: true
    },
    {
        id: '1',
        title: '민유홍 작가, 혈액학 전문의에서 화가로의 변신',
        source: '의학신문',
        date: '2025.10.31',
        url: 'http://www.bosa.co.kr/news/articleView.html?idxno=2261345',
        description: '40년 의사 생활을 마치고 새로운 예술 여정을 시작한 민유홍 작가의 이야기',
        thumbnailUrl: 'https://cdn.bosa.co.kr/news/photo/202510/2261345_295609_5113.jpg'
    },
    // {
    //   id: '3',
    //   title: '새로운 뉴스 제목',
    //   source: '언론사명',
    //   date: 'YYYY.MM.DD',
    //   url: 'https://...',
    //   description: '간단한 설명 (선택사항)',
    //   thumbnailUrl: 'https://...' // 기사 썸네일 URL (선택사항)
    // },
];
