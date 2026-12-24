import { useEffect, useState } from 'react';
import http from './api/http';

const loadingState = { data: null, loading: true, error: null };
const COLD_START_TIMEOUT = 75_000;
const RETRY_DELAY = 2_000;

function isTransient(error) {
  return ['ECONNABORTED', 'ETIMEDOUT', 'ERR_NETWORK'].includes(error.code)
    || [500, 502, 503, 504].includes(error.response?.status);
}

export default function useNotices(noticeId) {
  const [state, setState] = useState(loadingState);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const isList = noticeId === undefined;
    const url = isList ? '/api/notices/' : `/api/notices/${noticeId}/`;
    // Render 절전 해제에 약 1분이 걸릴 수 있다. 재시도에도 같은 마감 시간을 적용한다.
    const deadline = Date.now() + COLD_START_TIMEOUT;
    let retryTimer;

    async function load(canRetry, timeout) {
      try {
        const { data } = await http.get(url, { signal, timeout });
        if (!signal.aborted) setState({ data, loading: false, error: null });
      } catch (error) {
        if (signal.aborted) return;
        const remaining = deadline - Date.now() - RETRY_DELAY;
        if (canRetry && remaining > 0 && isTransient(error)) {
          retryTimer = setTimeout(() => load(false, remaining), RETRY_DELAY);
          return;
        }
        setState({ data: null, loading: false, error });
      }
    }

    setState(loadingState);
    // 상세 요청은 서버에서 조회수를 올리므로 목록만 한 번 재시도한다.
    load(isList, COLD_START_TIMEOUT);
    return () => {
      clearTimeout(retryTimer);
      controller.abort();
    };
  }, [noticeId]);

  return state;
}
