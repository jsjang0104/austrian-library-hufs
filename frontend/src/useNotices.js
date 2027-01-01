import { useEffect, useState } from 'react';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');
const loadingState = { data: null, loading: true, error: null };
const COLD_START_TIMEOUT = 75_000;
const RETRY_DELAY = 2_000;

export default function useNotices(noticeId) {
  const [state, setState] = useState(loadingState);

  useEffect(() => {
    const isList = noticeId === undefined;
    if (!isList && !/^[1-9]\d*$/.test(noticeId)) {
      setState({ noticeId, loading: false, data: null, error: null });
      return;
    }

    const url = `${API_URL}/api/notices/${isList ? '' : noticeId + '/'}`;
    const controller = new AbortController();
    const { signal } = controller;
    let retryTimer;

    function finish(data, error = null) {
      clearTimeout(timeout);
      clearTimeout(retryTimer);
      setState({ noticeId, data, loading: false, error });
    }

    // Render 절전 해제와 재시도에 하나의 제한 시간을 적용한다.
    const timeout = setTimeout(() => {
      controller.abort();
      finish(null, new Error('Notice request timed out'));
    }, COLD_START_TIMEOUT);

    async function load(canRetry) {
      let response;
      try {
        response = await fetch(url, { signal, credentials: 'omit' });
        if (!isList && response.status === 404) {
          if (!signal.aborted) finish(null);
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (isList && !Array.isArray(data)) throw new Error('Invalid notice list');
        if (!signal.aborted) finish(data);
      } catch (error) {
        if (signal.aborted) return;
        if (canRetry && (!response || [500, 502, 503, 504].includes(response.status))) {
          retryTimer = setTimeout(() => load(false), RETRY_DELAY);
          return;
        }
        finish(null, error);
      }
    }

    setState(loadingState);
    // 조회수가 중복 집계되지 않도록 목록만 한 번 재시도한다.
    load(isList);
    return () => {
      clearTimeout(timeout);
      clearTimeout(retryTimer);
      controller.abort();
    };
  }, [noticeId]);

  return state.noticeId === noticeId ? state : loadingState;
}
