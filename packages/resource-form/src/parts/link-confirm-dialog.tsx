import { FormFieldLabel } from '@openstad-headless/ui/src/form-elements/form-field-label';
import {
  Button,
  Dialog,
  DialogDescription,
  DialogTitle,
  SecondaryButton,
} from '@openstad-headless/ui/src/index.js';
import RteContent from '@openstad-headless/ui/src/rte-formatting/rte-content';
import {
  FormField,
  FormLabel,
  Heading,
  Textarea,
} from '@utrecht/component-library-react';
import React, { useEffect, useRef, useState } from 'react';

import './link-confirm-dialog.css';
import { LINK_CONFIRM_TEXTS } from './link-confirm-texts';
import {
  type LinkValue,
  linkKey,
  onlyDirectRemoved,
  splitAddedLinks,
} from './link-selection';

const MAX_MESSAGE_LENGTH = 1000;

type LinkConfirmDialogProps = {
  open: boolean;
  added: LinkValue[];
  removed: LinkValue[];
  directSources?: string[];
  title?: string;
  description?: string;
  messageLabel?: string;
  chosenHeading?: string;
  removedHeading?: string;
  ownHeading?: string;
  directHeading?: string;
  revokeTitle?: string;
  revokeDescription?: string;
  revokeConfirmText?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: (messages: Record<string, string>) => void;
  onCancel: () => void;
};

export function LinkConfirmDialog({
  open,
  added,
  removed,
  title = LINK_CONFIRM_TEXTS.title,
  description = LINK_CONFIRM_TEXTS.description,
  messageLabel = LINK_CONFIRM_TEXTS.messageLabel,
  chosenHeading = 'Gekozen:',
  removedHeading = 'Deze koppelingen worden ingetrokken:',
  ownHeading = 'Deze eigen inzendingen worden direct gekoppeld:',
  directHeading = 'Deze worden direct gekoppeld:',
  revokeTitle = LINK_CONFIRM_TEXTS.revokeTitle,
  revokeDescription,
  revokeConfirmText = 'Bevestigen',
  confirmText = 'Versturen',
  cancelText = 'Annuleren',
  directSources = [],
  onConfirm,
  onCancel,
}: LinkConfirmDialogProps) {
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [openMessages, setOpenMessages] = useState<Record<string, boolean>>({});
  const focusKey = useRef<string | null>(null);
  const textareas = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const { others, own, direct } = splitAddedLinks(added, directSources);
  const onlyRevoking = others.length === 0;
  const revokeText =
    revokeDescription ||
    (onlyDirectRemoved(removed, directSources)
      ? LINK_CONFIRM_TEXTS.revokeDirectDescription
      : LINK_CONFIRM_TEXTS.revokeDescription);

  useEffect(() => {
    if (open) {
      setMessages({});
      setOpenMessages({});
    }
  }, [open]);

  useEffect(() => {
    if (!focusKey.current) return;
    textareas.current[focusKey.current]?.focus();
    focusKey.current = null;
  }, [openMessages]);

  const toggleMessage = (key: string) => {
    const opening = !openMessages[key];
    if (opening) focusKey.current = key;
    setOpenMessages({ ...openMessages, [key]: opening });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => !isOpen && onCancel()}
      className="osc-link-confirm-dialog">
      <div className="osc-link-confirm-dialog-body">
        <DialogTitle>{onlyRevoking ? revokeTitle : title}</DialogTitle>
        <DialogDescription>
          <RteContent
            content={onlyRevoking ? revokeText : description}
            unwrapSingleRootDiv={true}
          />
        </DialogDescription>

        {others.length > 0 ? (
          <>
            <Heading level={3} className="osc-link-confirm-heading">
              {chosenHeading}
            </Heading>
            <ul className="osc-link-confirm-list">
              {others.map((item) => {
                const key = linkKey(item);
                const textareaId = `osc-link-message-${key.replace(/[^a-z0-9-]/gi, '-')}`;
                const isOpen = !!openMessages[key];
                return (
                  <li key={key}>
                    <span className="osc-link-confirm-name">{item.label}</span>
                    <button
                      type="button"
                      className="osc-link-confirm-toggle"
                      aria-expanded={isOpen}
                      aria-controls={textareaId}
                      onClick={() => toggleMessage(key)}>
                      <i className="ri-pencil-fill" aria-hidden="true"></i>
                      {messageLabel}
                    </button>
                    {isOpen ? (
                      <FormField type="text" className="osc-link-confirm-field">
                        <FormFieldLabel className="sr-only">
                          <FormLabel htmlFor={textareaId}>
                            {`${messageLabel}: ${item.label}`}
                          </FormLabel>
                        </FormFieldLabel>
                        <div className="utrecht-form-field__input">
                          <Textarea
                            id={textareaId}
                            ref={(element: HTMLTextAreaElement | null) => {
                              textareas.current[key] = element;
                            }}
                            maxLength={MAX_MESSAGE_LENGTH}
                            value={messages[key] || ''}
                            onChange={(
                              event: React.ChangeEvent<HTMLTextAreaElement>
                            ) =>
                              setMessages({
                                ...messages,
                                [key]: event.target.value,
                              })
                            }
                          />
                        </div>
                      </FormField>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}

        {own.length > 0 ? (
          <>
            <Heading level={3} className="osc-link-confirm-heading">
              {ownHeading}
            </Heading>
            <ul className="osc-link-confirm-list">
              {own.map((item) => (
                <li key={linkKey(item)}>
                  <span className="osc-link-confirm-name">{item.label}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {direct.length > 0 ? (
          <>
            <Heading level={3} className="osc-link-confirm-heading">
              {directHeading}
            </Heading>
            <ul className="osc-link-confirm-list">
              {direct.map((item) => (
                <li key={linkKey(item)}>
                  <span className="osc-link-confirm-name">{item.label}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {removed.length > 0 ? (
          <>
            <Heading level={3} className="osc-link-confirm-heading">
              {removedHeading}
            </Heading>
            <ul className="osc-link-confirm-list">
              {removed.map((item) => (
                <li key={linkKey(item)}>
                  <span className="osc-link-confirm-name">{item.label}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <div className="osc-link-confirm-actions">
          <Button type="button" onClick={() => onConfirm(messages)}>
            {onlyRevoking ? revokeConfirmText : confirmText}
          </Button>
          <SecondaryButton type="button" onClick={onCancel}>
            {cancelText}
          </SecondaryButton>
        </div>
      </div>
    </Dialog>
  );
}
