import { Alert, Button, Card, Result, Skeleton, Space, Tag, Typography } from 'antd';
import type { ReactNode } from 'react';
import { useData } from '../engine/data';
import { HelpDot } from '../ui/guide';

export const STATUS: Record<string, { label: string; color: string }> = {
  green: { label: 'Clean', color: 'success' }, amber: { label: 'To check', color: 'warning' }, red: { label: 'Mistakes', color: 'error' }, lock: { label: 'Locked', color: 'default' },
  bad: { label: 'Mistake', color: 'error' }, warn: { label: 'To check', color: 'warning' }, cannot: { label: 'Cannot audit', color: 'error' },
};
export const StatusTag = ({ s }: { s: string }) => <Tag color={STATUS[s]?.color} style={{ fontWeight: 600, fontSize: 14, padding: '2px 10px' }}>{STATUS[s]?.label ?? s}</Tag>;

export function Page({ title, help, sub, extra, children }: { title: string; help?: string; sub?: ReactNode; extra?: ReactNode; children: ReactNode }) {
  const { board, loading, error, reload } = useData();
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <Typography.Title level={1} style={{ margin: 0, fontWeight: 750 }}>{title}{help && <HelpDot k={help} size={17} />}</Typography.Title>
          {sub && <Typography.Paragraph type="secondary" style={{ margin: '6px 0 0', fontSize: 16 }}>{sub}</Typography.Paragraph>}
        </div>
        {extra && <Space wrap>{extra}</Space>}
      </div>
      {error ? <Result status="warning" title="The audit engine could not start" subTitle={error} extra={<Button type="primary" onClick={reload}>Try again</Button>} />
        : !board && loading ? <Card><Skeleton active paragraph={{ rows: 8 }} /></Card>
        : children}
    </div>
  );
}

export const Note = ({ children }: { children: ReactNode }) => <Alert type="info" showIcon message={children} style={{ marginBottom: 16, fontSize: 15 }} />;

export async function copyText(t: string) { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }
