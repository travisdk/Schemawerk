// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Domain.Abstractions;

public interface IUnitOfWork
{
    Task Save();
}
