#!/bin/bash
# Скрипт для освобождения порта 3000 (Linux/Mac)

echo "Поиск процессов на порту 3000..."

PID=$(lsof -ti:3000)

if [ -z "$PID" ]; then
    echo "Порт 3000 свободен!"
else
    echo "Найден процесс с PID: $PID"
    ps -p $PID
    read -p "Остановить этот процесс? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        kill -9 $PID
        echo "Процесс остановлен!"
    fi
fi

echo ""
echo "Альтернатива: Используйте другой порт, создав client/.env с содержимым:"
echo "PORT=3001"

