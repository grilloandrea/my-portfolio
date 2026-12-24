import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import './styles/tokens.css';
import './styles/base.css';
import { APP_NAME, BOOTSTRAP_MESSAGE } from '@/shared/bootstrap';

const message = document.querySelector<HTMLElement>('[data-bootstrap-message]');

if (message) {
  message.textContent = BOOTSTRAP_MESSAGE;
}

document.documentElement.dataset.app = APP_NAME.toLowerCase();
document.documentElement.dataset.ready = 'true';
