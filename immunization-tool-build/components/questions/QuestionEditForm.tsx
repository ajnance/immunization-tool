'use client';
// Edit a question's text (Home's Open Questions and Visit Prep): Cancel and Save, with
// an underlined Delete at the right of the same row.
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { useDeleteQuestion, useUpdateQuestion } from '@/lib/api/hooks';
import type { Question } from '@/lib/api/schemas';
import { Button } from '@/components/design-system/atoms/Button';
import { TextArea } from '@/components/design-system/atoms/FormControl';
import { LinkButton } from '@/components/design-system/atoms/TextLink';
import s from './questionEditForm.module.css';

export function QuestionEditForm({ childId, question, onDone, className }: { childId: string; question: Question; onDone(): void; className?: string }) {
  const t = useTranslations('visitPrep');
  const tErr = useTranslations('errors');
  const update = useUpdateQuestion(childId);
  const remove = useDeleteQuestion(childId);
  const [draft, setDraft] = useState(question.text);
  const uid = useId();

  return (
    <form
      className={`${s.form} ${className ?? ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        // The question needs text.
        if (!draft.trim()) return;
        update.mutate({ id: question.id, patch: { text: draft.trim(), updatedAt: question.updatedAt } }, { onSuccess: onDone });
      }}
    >
      <label htmlFor={`${uid}-edit`} className="visually-hidden">
        {t('editLabel')}
      </label>
      <TextArea size="sm" id={`${uid}-edit`} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <div className={s.buttons}>
        <Button type="button" onClick={onDone}>
          {t('cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={!draft.trim() || update.isPending}>
          {t('save')}
        </Button>
        <LinkButton
          className={s.delete}
          strong={false}
          disabled={remove.isPending}
          onClick={() => remove.mutate(question.id)}
          aria-label={t('deleteQuestionFor', { text: question.text })}
        >
          {t('deleteQuestion')}
        </LinkButton>
      </div>
      {(update.isError || remove.isError) && (
        <p role="alert" className={s.error}>
          {tErr('saveFailed')}
        </p>
      )}
    </form>
  );
}
